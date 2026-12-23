import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { renderFilename } from '@core/export/filename';
import { EXPORT_FORMATS, FORMAT_EXTENSION, themeResolveOptions } from '@core/export/formats';
import { textWithFallback } from '@core/i18n/locales';
import { metadataWarnings } from '@core/metadata/propose';
import { resolveCv } from '@core/resolver/resolve';
import { applyThemePatch, type ThemeManifest } from '@core/themes/manifest';
import { DEFAULT_FILENAME_TEMPLATE, inLocale, PAGE_SIZES, type PageSize } from '@core/variants/schema';
import { AtsPanel } from '../export/AtsPanel';
import { BatchExport, BatchPlan, useBatchSelection } from '../export/BatchExport';
import { InspectFile } from '../export/InspectFile';
import { MetadataPanel } from '../export/MetadataPanel';
import { ParserView } from '../export/ParserView';
import { ExportResultCard, type ExportResult } from '../export/ResultCard';
import { PreviewPane, type RenderedPreview } from '../preview/PreviewPane';
import { EXPORT_MODES, useNavigation } from '../store/navigation';
import { draftFor, useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import { activeVariantOf, editVariant } from '../store/variants';
import { HelpTip, type HelpTopic } from '../help/HelpTip';
import { confirmAction, notifySuccess } from '../feedback/feedback-store';

type Tab = 'preview' | 'parser' | 'ats';

/** Formats whose name needs an explanation (help tips, ADR 0023). */
const FORMAT_HELP: Partial<Record<(typeof EXPORT_FORMATS)[number], HelpTopic>> = {
  txt: 'atsText',
  json: 'cvBuilderJson',
  jsonresume: 'jsonResume',
};

export function ExportScreen() {
  const { t, i18n } = useTranslation();
  const ids = useId();
  const doc = useProjectStore((s) => s.document);
  const settings = useOutputSettings();
  const stored = doc ? activeVariantOf(doc, settings.activeVariantId) : null;
  const [locale, setLocale] = useState(() => stored?.locale ?? 'en');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [tab, setTab] = useState<Tab>('preview');
  const [rendered, setRendered] = useState<RenderedPreview | null>(null);
  const [parserText, setParserText] = useState<string | null>(null);
  const onRendered = useCallback((r: RenderedPreview) => {
    setRendered(r);
    setParserText(null);
  }, []);
  const mode = useNavigation((s) => s.exportMode);
  const setMode = useNavigation((s) => s.setExportMode);
  const batch = useBatchSelection(doc);
  /** null = not chosen yet: the properties step opens by itself only when something needs attention. */
  const [metaOpen, setMetaOpen] = useState<boolean | null>(null);
  const metaStep = useRef<HTMLDivElement>(null);
  const [showMeta, setShowMeta] = useState(0);
  useEffect(() => {
    if (showMeta > 0) metaStep.current?.scrollIntoView({ block: 'start' });
  }, [showMeta]);

  const themeSummary = settings.themes.find((th) => th.id === stored?.themeId);
  const manifest: ThemeManifest | null = useMemo(() => {
    if (!themeSummary) return null;
    try {
      return applyThemePatch(themeSummary.manifest, draftFor(settings.draft, themeSummary.id) ?? {});
    } catch {
      return themeSummary.manifest;
    }
  }, [themeSummary, settings.draft]);

  const exportLocale = doc?.locales.available.includes(locale) ? locale : (doc?.locales.default ?? 'en');
  const variant = useMemo(() => (stored ? inLocale(stored, exportLocale) : null), [stored, exportLocale]);
  const resolved = useMemo(
    () =>
      doc && variant
        ? resolveCv(
            doc,
            variant,
            manifest ? themeResolveOptions({ manifest, css: '', source: 'builtin' }) : {},
          )
        : null,
    [doc, variant, manifest],
  );
  if (!doc || !stored || !variant || !resolved) return null;

  const fileName = renderFilename(stored.filenameTemplate ?? DEFAULT_FILENAME_TEMPLATE, {
    name: doc.profile.name,
    variant: stored.name,
    locale: exportLocale,
    theme: stored.themeId,
    ext: FORMAT_EXTENSION[settings.format],
  });
  const themeName = themeSummary ? textWithFallback(themeSummary.name, i18n.language, 'en') : stored.themeId;
  const metaIsOpen = metaOpen ?? metadataWarnings(resolved.metadata).length > 0;

  /** From the batch's pre-flight list: open that variant and language in the single-file tab, at step 3. */
  const editFromBatch = (variantId: string, rowLocale: string) => {
    settings.update({ activeVariantId: variantId });
    setLocale(rowLocale);
    setMetaOpen(true);
    setMode('single');
    setShowMeta((n) => n + 1);
  };

  const run = async () => {
    // Ask first, say what will be written (ADR 0036); the save dialog then asks where.
    const ok = await confirmAction({
      title: t('confirm.exportFile.title', { file: fileName }),
      // The CV Builder JSON holds every language; the other formats one variant in one language.
      body: t(settings.format === 'json' ? 'confirm.exportFile.bodyAll' : 'confirm.exportFile.body', {
        format: t(`export.formats.${settings.format}.name`),
        variant: stored.name,
        locale: exportLocale,
      }),
      confirmLabel: t('confirm.export'),
    });
    if (!ok) return;
    setBusy(true);
    setResult(null);
    try {
      await useProjectStore.getState().flush();
      const current = useProjectStore.getState().document ?? doc;
      const latest = inLocale(activeVariantOf(current, settings.activeVariantId), exportLocale);
      const themePatch = draftFor(useOutputSettings.getState().draft, latest.themeId);
      const written = await window.cvApi.exportCv({
        document: current,
        variant: latest,
        format: settings.format,
        fileName,
        ...(themePatch ? { themePatch } : {}),
      });
      setResult(written);
      if (written.status === 'saved') {
        notifySuccess(
          t(written.verification.ok ? 'done.exported' : 'done.exportedUnverified', {
            file: written.fileName,
          }),
          [
            {
              label: t('done.openFolder'),
              testId: 'notice-open-folder',
              run: () => void window.cvApi.revealExport(written.path),
            },
          ],
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="export-screen">
      <div role="tablist" aria-label={t('export.modes')} className="aside-tabs export-modes">
        {EXPORT_MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            id={`${ids}-mode-${m}`}
            aria-selected={mode === m}
            aria-controls={`${ids}-mode-panel`}
            className="aside-tabs__tab"
            data-testid={`export-mode-${m}`}
            onClick={() => {
              setMode(m);
            }}
          >
            {t(`export.mode.${m}`)}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${ids}-mode-panel`}
        aria-labelledby={`${ids}-mode-${mode}`}
        className="export-screen__panel"
      >
        {mode === 'single' ? (
          <div className="export">
            <div className="export__form">
              <section className="card" aria-labelledby={`${ids}-what`}>
                <h2 id={`${ids}-what`} className="export-step__title">
                  <span className="export-step__number">1</span>
                  {t('export.what')}
                </h2>
                <div className="field-row field-row--4">
                  <div className="field">
                    <label className="field-label" htmlFor={`${ids}-variant`}>
                      {t('export.variant')}
                    </label>
                    <select
                      id={`${ids}-variant`}
                      data-testid="export-variant"
                      value={stored.id}
                      onChange={(e) => {
                        const next = doc.variants.find((v) => v.id === e.target.value);
                        settings.update({ activeVariantId: e.target.value });
                        if (next) setLocale(next.locale);
                      }}
                    >
                      {doc.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor={`${ids}-locale`}>
                      {t('export.language')}
                    </label>
                    <select
                      id={`${ids}-locale`}
                      data-testid="export-locale"
                      value={exportLocale}
                      onChange={(e) => {
                        setLocale(e.target.value);
                      }}
                    >
                      {doc.locales.available.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor={`${ids}-theme`}>
                      {t('export.theme')}
                    </label>
                    <select
                      id={`${ids}-theme`}
                      data-testid="export-theme"
                      value={stored.themeId}
                      onChange={(e) => {
                        const themeId = e.target.value;
                        editVariant(stored.id, (v) => ({ ...v, themeId }));
                      }}
                    >
                      {settings.themes.map((th) => (
                        <option key={th.id} value={th.id}>
                          {textWithFallback(th.name, i18n.language, 'en')}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor={`${ids}-page`}>
                      {t('export.pageSize')}
                    </label>
                    <select
                      id={`${ids}-page`}
                      data-testid="export-page-size"
                      value={stored.pageSize}
                      onChange={(e) => {
                        const pageSize = e.target.value as PageSize;
                        editVariant(stored.id, (v) => ({ ...v, pageSize }));
                      }}
                    >
                      {PAGE_SIZES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="field-help">{t('export.variantHint')}</p>
              </section>

              <section className="card" aria-labelledby={`${ids}-format`}>
                <h2 id={`${ids}-format`} className="export-step__title">
                  <span className="export-step__number">2</span>
                  {t('export.formatStep')}
                </h2>
                <fieldset className="field">
                  <legend className="field-label">{t('export.format')}</legend>
                  <div className="format-list">
                    {EXPORT_FORMATS.map((f) => (
                      <span key={f} className="format-option-row">
                        <label className="format-option">
                          <input
                            type="radio"
                            name={`${ids}-format`}
                            value={f}
                            data-testid={`export-format-${f}`}
                            checked={settings.format === f}
                            onChange={() => {
                              settings.update({ format: f });
                            }}
                          />
                          <span>
                            <strong>{t(`export.formats.${f}.name`)}</strong>
                            <span className="muted"> — {t(`export.formats.${f}.hint`)}</span>
                          </span>
                        </label>
                        {FORMAT_HELP[f] && (
                          <HelpTip topic={FORMAT_HELP[f]} term={t(`export.formats.${f}.name`)} />
                        )}
                      </span>
                    ))}
                  </div>
                </fieldset>

                <div className="field">
                  <span className="label-with-help">
                    <label className="field-label" htmlFor={`${ids}-template`}>
                      {t('export.filenameTemplate')}
                    </label>
                    <HelpTip topic="filenameTemplate" term={t('export.filenameTemplate')} />
                  </span>
                  <input
                    id={`${ids}-template`}
                    data-testid="export-template"
                    value={stored.filenameTemplate ?? DEFAULT_FILENAME_TEMPLATE}
                    onChange={(e) => {
                      const template = e.target.value;
                      editVariant(stored.id, (v) => ({ ...v, filenameTemplate: template }));
                    }}
                    aria-describedby={`${ids}-template-help`}
                  />
                  <span id={`${ids}-template-help`} className="field-help">
                    {t('export.filenameHelp')}
                  </span>
                </div>
              </section>

              <div
                ref={metaStep}
                className="export-step"
                // Once the user is inside the step, its open/closed state stops following the warnings, so fixing
                // the last warning does not fold away the field being typed in.
                onFocus={() => {
                  setMetaOpen((current) => current ?? metaIsOpen);
                }}
              >
                <MetadataPanel
                  step={3}
                  open={metaIsOpen}
                  onToggle={() => {
                    setMetaOpen(!metaIsOpen);
                  }}
                  doc={doc}
                  variant={stored}
                  locale={exportLocale}
                  format={settings.format}
                  meta={resolved.metadata}
                  fileName={fileName}
                  pageSize={stored.pageSize}
                  pageCount={rendered?.pageCount ?? null}
                />
              </div>

              {resolved.missingTranslations.length > 0 && (
                <p className="badge badge--warning">
                  {t('preview.missing', { count: resolved.missingTranslations.length, locale: exportLocale })}
                </p>
              )}
              {draftFor(settings.draft, stored.themeId) && (
                <p className="notice">{t('export.unsavedTheme')}</p>
              )}
              <div className="export__actions export__actions--sticky">
                <button
                  type="button"
                  className="button button--primary"
                  data-testid="export-run"
                  disabled={busy}
                  onClick={() => void run()}
                >
                  {busy
                    ? t('export.exporting')
                    : t('export.run', { format: t(`export.formats.${settings.format}.name`) })}
                </button>
                <span className="muted">
                  {stored.name} · {themeName} · {stored.pageSize} · {exportLocale}
                </span>
              </div>

              {result && <ExportResultCard result={result} />}
            </div>
            <aside className="export__preview">
              <div role="tablist" aria-label={t('export.reviewTabs')} className="aside-tabs">
                {(['preview', 'parser', 'ats'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    id={`${ids}-tab-${id}`}
                    aria-selected={tab === id}
                    aria-controls={`${ids}-panel-${id}`}
                    className="aside-tabs__tab"
                    data-testid={`export-tab-${id}`}
                    onClick={() => {
                      setTab(id);
                    }}
                  >
                    {t(`export.tabs.${id}`)}
                  </button>
                ))}
              </div>
              {/* The preview stays mounted: the parser view and the ATS checks read the PDF it renders. */}
              <div
                role="tabpanel"
                id={`${ids}-panel-preview`}
                aria-labelledby={`${ids}-tab-preview`}
                hidden={tab !== 'preview'}
              >
                <PreviewPane
                  locale={exportLocale}
                  hideTitle
                  onRendered={onRendered}
                  windowSource={{ origin: 'export', kind: 'single', variantId: null, locale: exportLocale }}
                />
              </div>
              <div
                role="tabpanel"
                id={`${ids}-panel-parser`}
                aria-labelledby={`${ids}-tab-parser`}
                hidden={tab !== 'parser'}
              >
                {tab !== 'preview' && <ParserView pdf={rendered?.pdf ?? null} onText={setParserText} />}
              </div>
              <div
                role="tabpanel"
                id={`${ids}-panel-ats`}
                aria-labelledby={`${ids}-tab-ats`}
                hidden={tab !== 'ats'}
              >
                {tab === 'ats' && (
                  <AtsPanel cv={resolved} theme={manifest} pdf={rendered?.pdf ?? null} text={parserText} />
                )}
              </div>
            </aside>
          </div>
        ) : mode === 'batch' ? (
          <div className="export">
            <div className="export__form">
              <BatchExport doc={doc} batch={batch} onEdit={editFromBatch} />
            </div>
            <aside className="export__preview">
              <BatchPlan jobs={batch.jobs} />
            </aside>
          </div>
        ) : (
          <div className="export export--one-column">
            <div className="export__form">
              <InspectFile />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
