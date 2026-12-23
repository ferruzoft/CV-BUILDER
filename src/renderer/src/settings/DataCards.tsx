import { useCallback, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CvApi } from '@shared/api';
import { useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import { HelpTip } from '../help/HelpTip';
import { errorText } from '../store/error-text';

type Backup = Awaited<ReturnType<CvApi['listBackups']>>[number];

function size(n: number): string {
  return n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`;
}

/** Backups: the automatic and manual copies of the project, and restoring one. */
export function BackupsCard() {
  const { t, i18n } = useTranslation();
  const ids = useId();
  const [backups, setBackups] = useState<Backup[] | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  // Bumped to reload the list after a backup or a restore.
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);
  useEffect(() => {
    let alive = true;
    void window.cvApi.listBackups().then((list) => {
      if (alive) setBackups(list);
    });
    return () => {
      alive = false;
    };
  }, [version]);

  const date = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
  const reason = (r: string) =>
    t(`backups.reason.${r.startsWith('schema-v') ? 'schema' : r}`, {
      defaultValue: r,
      version: r.replace('schema-v', ''),
    });

  return (
    <section className="card" aria-labelledby={`${ids}-title`} data-testid="backups">
      <div className="label-with-help">
        <h2 id={`${ids}-title`}>{t('backups.title')}</h2>
        <HelpTip topic="backups" term={t('backups.title')} />
      </div>
      <p className="muted">{t('backups.hint')}</p>
      <div className="button-row">
        <button
          type="button"
          className="button"
          data-testid="backup-now"
          onClick={() => {
            void (async () => {
              await useProjectStore.getState().flush();
              const { name } = await window.cvApi.createBackup();
              setMessage(name ? { kind: 'info', text: t('backups.created') } : null);
              refresh();
            })();
          }}
        >
          {t('backups.now')}
        </button>
        <button type="button" className="button" onClick={() => void window.cvApi.revealDataFolder()}>
          {t('settings.openDataFolder')}
        </button>
      </div>
      {message && (
        <p className={message.kind === 'error' ? 'field-error' : 'muted'} role="status">
          {message.text}
        </p>
      )}
      {backups?.length === 0 && <p className="muted">{t('backups.none')}</p>}
      {backups && backups.length > 0 && (
        <table className="meta-table backups-table" data-testid="backups-list">
          <thead>
            <tr>
              <th scope="col">{t('backups.date')}</th>
              <th scope="col">{t('backups.why')}</th>
              <th scope="col">{t('backups.size')}</th>
              <th scope="col">
                <span className="visually-hidden">{t('backups.restore')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {backups.map((b) => (
              <tr key={b.name} data-testid="backup-row" data-reason={b.reason}>
                <td>{date(b.createdAt)}</td>
                <td>{reason(b.reason)}</td>
                <td>{size(b.size)}</td>
                <td>
                  {confirming === b.name ? (
                    <button
                      type="button"
                      className="button button--small button--danger"
                      data-testid="backup-restore-confirm"
                      onClick={() => {
                        setConfirming(null);
                        void (async () => {
                          await useProjectStore.getState().flush();
                          const result = await window.cvApi.restoreBackup(b.name);
                          if (result.status === 'imported') {
                            useProjectStore.getState().openSaved(result.document, {
                              kind: 'info',
                              key: 'notice.restored',
                              params: { file: result.backupFile ?? '' },
                            });
                            setMessage({ kind: 'info', text: t('backups.restored') });
                          } else if (result.status === 'error') {
                            setMessage({
                              kind: 'error',
                              text: t(`importError.${result.reason}`, { message: result.message }),
                            });
                          }
                          refresh();
                        })();
                      }}
                    >
                      {t('backups.restoreConfirm')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button button--small"
                      data-testid="backup-restore"
                      onClick={() => {
                        setConfirming(b.name);
                      }}
                    >
                      {t('backups.restore')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** The whole project (data + user themes) as one zip file, to move it or keep it safe. */
export function ProjectZipCard() {
  const { t } = useTranslation();
  const ids = useId();
  const [message, setMessage] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [confirmImport, setConfirmImport] = useState(false);
  return (
    <section className="card" aria-labelledby={`${ids}-title`} data-testid="project-zip">
      <div className="label-with-help">
        <h2 id={`${ids}-title`}>{t('projectZip.title')}</h2>
        <HelpTip topic="projectZip" term={t('projectZip.title')} />
      </div>
      <p className="muted">{t('projectZip.hint')}</p>
      <div className="button-row">
        <button
          type="button"
          className="button"
          data-testid="zip-export"
          onClick={() => {
            void (async () => {
              await useProjectStore.getState().flush();
              const result = await window.cvApi.exportProjectZip();
              if (result.status === 'saved') {
                setMessage({
                  kind: 'info',
                  text: t('projectZip.saved', { file: result.fileName, themes: result.themes.length }),
                });
              } else if (result.status === 'error') {
                setMessage({
                  kind: 'error',
                  text: t('projectZip.exportFailed', { message: result.message }),
                });
              }
            })();
          }}
        >
          {t('projectZip.export')}
        </button>
        {confirmImport ? (
          <button
            type="button"
            className="button button--danger"
            data-testid="zip-import-confirm"
            onClick={() => {
              setConfirmImport(false);
              void (async () => {
                await useProjectStore.getState().flush();
                // A failure main did not foresee (a full disk, a rejected reply) still gets a message (SA-20261223-09).
                const result = await window.cvApi.importProjectZip().catch((error: unknown) => {
                  setMessage({ kind: 'error', text: t('error.unexpected', { message: errorText(error) }) });
                  // It may have failed after the project was replaced (writing a theme or a font): show what is on
                  // disk, so the next autosave cannot put the old document back over it (found in review).
                  void useProjectStore.getState().init();
                  return null;
                });
                if (result === null) return;
                if (result.status === 'imported') {
                  // New user themes: reload the list here and in main, or variants using them would
                  // silently print with the default theme until the next start.
                  if (
                    result.themesImported.length > 0 ||
                    result.fontsImported.length > 0 ||
                    result.iconsImported.length > 0
                  ) {
                    await useOutputSettings.getState().loadThemes();
                  }
                  useProjectStore.getState().openSaved(result.document, {
                    kind: 'info',
                    key: 'notice.importedWithBackup',
                    params: { file: result.backupFile ?? '' },
                  });
                  setMessage({
                    kind: 'info',
                    text:
                      t('projectZip.imported', {
                        themes: result.themesImported.join(', ') || '—',
                        skipped: result.themesSkipped.join(', ') || '—',
                      }) +
                      (result.fontsImported.length > 0
                        ? ` ${t('projectZip.fonts', { fonts: result.fontsImported.join(', ') })}`
                        : '') +
                      (result.iconsImported.length > 0
                        ? ` ${t('projectZip.icons', { icons: result.iconsImported.join(', ') })}`
                        : ''),
                  });
                } else if (result.status === 'error') {
                  setMessage({
                    kind: 'error',
                    text: t(`importError.${result.reason}`, { message: result.message }),
                  });
                }
              })();
            }}
          >
            {t('projectZip.importConfirm')}
          </button>
        ) : (
          <button
            type="button"
            className="button"
            data-testid="zip-import"
            onClick={() => {
              setConfirmImport(true);
            }}
          >
            {t('projectZip.import')}
          </button>
        )}
      </div>
      {message && (
        <p
          className={message.kind === 'error' ? 'field-error' : 'muted'}
          role="status"
          data-testid="zip-message"
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
