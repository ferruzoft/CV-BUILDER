import { describe, expect, it } from 'vitest';
import { duplicateVariant } from '@core/variants/operations';
import { FOLLOW_ACTIVE, previewContent, type PreviewInputs } from '@shared/preview-content';
import { fixtureDocument } from './core/helpers';

/** What the preview window shows, from the main window's state (ADR 0025). */

function inputs(patch: Partial<PreviewInputs> = {}): PreviewInputs {
  return {
    doc: fixtureDocument(),
    activeId: 'general',
    editLocale: 'es',
    draft: null,
    source: FOLLOW_ACTIVE,
    language: 'pt',
    ...patch,
  };
}

describe('preview window content', () => {
  it('follows the active variant in the language being edited, with the theme draft of its theme', () => {
    const doc = fixtureDocument();
    const themeId = doc.variants[0]?.themeId ?? '';
    const content = previewContent(inputs({ doc, draft: { themeId, patch: { tokens: { fontSize: 12 } } } }));
    expect(content.language).toBe('pt');
    expect(content.panes).toHaveLength(1);
    expect(content.panes[0]?.variant.locale).toBe('es');
    expect(content.panes[0]?.document).toBe(doc); // as it is in memory, unsaved edits included
    expect(content.panes[0]?.themePatch).toEqual({ tokens: { fontSize: 12 } });
    expect(content.title).toBe(`${doc.variants[0]?.name ?? ''} · es`);
    // A draft of another theme is not applied.
    expect(
      previewContent(inputs({ draft: { themeId: 'other', patch: {} } })).panes[0]?.themePatch,
    ).toBeUndefined();
  });

  it('shows two variants side by side, and what is left when one is deleted', () => {
    const base = fixtureDocument();
    const copy = duplicateVariant(base, 'general', 'Copy');
    if (typeof copy === 'string') throw new Error(copy);
    const { document: doc, id } = copy;
    const source = {
      origin: 'compare',
      kind: 'compare' as const,
      variantIds: [id, 'general'] as [string, string],
      locale: 'en',
    };
    const both = previewContent(inputs({ doc, source }));
    expect(both.panes.map((p) => p.variant.id)).toEqual([id, 'general']);
    expect(both.title).toContain(' ↔ ');
    const gone = previewContent(inputs({ doc: base, source }));
    expect(gone.panes.map((p) => p.variant.id)).toEqual(['general']);
  });

  it('falls back to the active variant, the default language and Spanish UI when something is missing', () => {
    const source = { origin: 'variants', kind: 'single' as const, variantId: 'deleted', locale: 'fr' };
    const content = previewContent(inputs({ source, language: 'de' }));
    expect(content.panes[0]?.variant.id).toBe('general');
    expect(content.panes[0]?.variant.locale).toBe(fixtureDocument().locales.default);
    expect(content.language).toBe('es');
    expect(previewContent(inputs({ doc: null }))).toEqual({ title: '', language: 'pt', panes: [] });
  });
});
