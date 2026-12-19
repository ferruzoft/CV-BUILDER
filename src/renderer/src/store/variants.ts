import type { CvDocument, Variant } from '@core/model/schema';
import { findVariant, updateVariant } from '@core/variants/operations';
import {
  DEFAULT_FILENAME_TEMPLATE,
  DEFAULT_THEME_ID,
  defaultVariant,
  PAGE_SIZES,
} from '@core/variants/schema';
import { useOutputSettings } from './output-settings';
import { useProjectStore } from './project-store';

/** The active variant of a document (the first one if the remembered id no longer exists). */
export function activeVariantOf(doc: CvDocument, activeId: string): Variant {
  return findVariant(doc, activeId) ?? doc.variants[0] ?? defaultVariant(doc.locales.default);
}

/** The variant shown by the previews and preselected for export. */
export function useActiveVariant(): Variant | null {
  const doc = useProjectStore((s) => s.document);
  const activeId = useOutputSettings((s) => s.activeVariantId);
  return doc ? activeVariantOf(doc, activeId) : null;
}

/** Changes a variant (saved with the project, like any edit). */
export function editVariant(id: string, update: (v: Variant) => Variant): void {
  useProjectStore.getState().apply((doc) => updateVariant(doc, id, update));
}

/** Changes the active variant. */
export function editActiveVariant(update: (v: Variant) => Variant): void {
  const doc = useProjectStore.getState().document;
  if (!doc) return;
  editVariant(activeVariantOf(doc, useOutputSettings.getState().activeVariantId).id, update);
}

/**
 * Once, after upgrading from a version without variants: the theme, page size and file name template
 * that were remembered on this machine move into the default variant, if it still has the defaults.
 */
export function adoptLegacyOutputSettings(): void {
  const settings = useOutputSettings.getState();
  const doc = useProjectStore.getState().document;
  const legacy = settings.legacy;
  if (!doc || !legacy) return;
  const first = doc.variants[0];
  const untouched =
    first?.themeId === DEFAULT_THEME_ID && first.pageSize === 'A4' && first.filenameTemplate === undefined;
  if (first && untouched) {
    const pageSize = PAGE_SIZES.find((p) => p === legacy.pageSize);
    editVariant(first.id, (v) => ({
      ...v,
      ...(legacy.themeId ? { themeId: legacy.themeId } : {}),
      ...(pageSize ? { pageSize } : {}),
      ...(legacy.filenameTemplate && legacy.filenameTemplate !== DEFAULT_FILENAME_TEMPLATE
        ? { filenameTemplate: legacy.filenameTemplate }
        : {}),
    }));
  }
  useOutputSettings.setState({ legacy: null });
  settings.update({}); // rewrites the stored settings without the old keys
}
