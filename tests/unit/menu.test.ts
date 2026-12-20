import { describe, expect, it } from 'vitest';
import { buildApplicationMenuTemplate, MENU_LABELS } from '../../src/main/menu';

interface Item {
  id?: string;
  label?: string;
  submenu?: unknown;
}

function flatten(items: readonly Item[]): Item[] {
  return items.flatMap((item) => [
    item,
    ...(Array.isArray(item.submenu) ? flatten(item.submenu as Item[]) : []),
  ]);
}

describe('native menu (ADR 0019)', () => {
  it('has every label in every interface language', () => {
    const keys = Object.keys(MENU_LABELS.en).sort();
    for (const labels of Object.values(MENU_LABELS)) {
      expect(Object.keys(labels).sort()).toEqual(keys);
      for (const value of Object.values(labels)) expect(value.trim()).not.toBe('');
    }
  });

  it.each([
    ['es', ['Archivo', 'Edición', 'Ver', 'Ventana', 'Ayuda']],
    ['pt', ['Arquivo', 'Editar', 'Exibir', 'Janela', 'Ajuda']],
    ['en', ['File', 'Edit', 'View', 'Window', 'Help']],
  ] as const)('top-level menus in %s', (language, labels) => {
    const top = buildApplicationMenuTemplate(false, language).map((m) => m.label);
    expect(top.filter((l) => l !== undefined).slice(-5)).toEqual(labels);
  });

  it('keeps the app commands, whatever the language', () => {
    const ids = flatten(buildApplicationMenuTemplate(false, 'pt')).map((i) => i.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'app-home',
        'app-undo',
        'app-redo',
        'app-tutorial',
        'app-preview-window',
        'app-manual',
      ]),
    );
  });

  it('offers developer tools only in development', () => {
    const labels = (dev: boolean) => flatten(buildApplicationMenuTemplate(dev, 'en')).map((i) => i.label);
    expect(labels(true)).toContain(MENU_LABELS.en.devTools);
    expect(labels(false)).not.toContain(MENU_LABELS.en.devTools);
  });
});
