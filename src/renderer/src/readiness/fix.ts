import type { ReadinessFix } from '@core/readiness/score';
import { addStandardSection } from '@core/model/structure';
import { useNavigation } from '../store/navigation';
import { useProjectStore } from '../store/project-store';

/**
 * Takes the user to where a readiness criterion is fixed (ADR 0029): a profile field, a section or item, the
 * translations panel, or another screen. "Add a summary" adds the standard section (undoable) and opens it.
 */
export function applyFix(fix: ReadinessFix): void {
  const nav = useNavigation.getState();
  const project = useProjectStore.getState();
  switch (fix.kind) {
    case 'profile':
      nav.go('editor');
      project.focusOn({ fieldId: fix.field });
      return;
    case 'section':
      nav.go('editor');
      if (fix.itemId === undefined) project.select({ kind: 'section', sectionId: fix.sectionId });
      else
        project.focusOn({
          sectionId: fix.sectionId,
          itemId: fix.itemId,
          ...(fix.fieldId !== undefined ? { fieldId: fix.fieldId } : {}),
        });
      return;
    case 'addSection': {
      let created = '';
      project.apply(
        (doc) => {
          const result = addStandardSection(doc, fix.role);
          created = result.sectionId;
          return result.doc;
        },
        { checkpoint: true },
      );
      nav.go('editor');
      if (created !== '') project.select({ kind: 'section', sectionId: created });
      return;
    }
    case 'translations':
      nav.go('editor');
      nav.setEditorAside('translations');
      return;
    case 'screen':
      nav.go(fix.screen);
      return;
  }
}
