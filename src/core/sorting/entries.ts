/**
 * Default order of dated entries: end date descending (current ones first), then start
 * date descending. Entries without dates keep their relative order after dated ones.
 * Sections with `sortMode: 'manual'` keep the array order instead.
 */
import { dateSortKey, type DateRange } from '../dates/partial-date';
import type { FieldDefinition, Section, SectionItem } from '../model/schema';

const CURRENT = Number.POSITIVE_INFINITY;

interface Keys {
  end: number;
  start: number;
}

function isRange(value: unknown): value is DateRange {
  return typeof value === 'object' && value !== null && 'start' in value && 'end' in value;
}

/** Picks the first dateRange field, otherwise the first date field, of the section. */
export function sortDateField(fields: readonly FieldDefinition[]): FieldDefinition | undefined {
  return fields.find((f) => f.type === 'dateRange') ?? fields.find((f) => f.type === 'date');
}

/**
 * Sort keys from the first dateRange field (a range `end: null` = current → sorts first),
 * otherwise from the first date field (a single date counts as both start and end).
 */
function keysFor(item: SectionItem, fields: readonly FieldDefinition[]): Keys | null {
  for (const field of fields) {
    const value = item.values[field.id];
    if (field.type === 'dateRange' && isRange(value)) {
      return {
        end: value.end === null ? CURRENT : dateSortKey(value.end, 'end'),
        start: value.start === null ? Number.NEGATIVE_INFINITY : dateSortKey(value.start, 'start'),
      };
    }
  }
  for (const field of fields) {
    const value = item.values[field.id];
    if (field.type === 'date' && typeof value === 'string') {
      const key = dateSortKey(value, 'end');
      if (!Number.isNaN(key)) return { end: key, start: dateSortKey(value, 'start') };
    }
  }
  return null;
}

function desc(a: number, b: number): number {
  // No subtraction: Infinity - Infinity is NaN.
  return a === b ? 0 : a > b ? -1 : 1;
}

export function compareByDatesDesc(a: Keys, b: Keys): number {
  return desc(a.end, b.end) || desc(a.start, b.start);
}

/** Returns the items in display order (never mutates). */
export function orderedItems(section: Pick<Section, 'sortMode' | 'fields' | 'items'>): SectionItem[] {
  if (section.sortMode === 'manual') return [...section.items];
  const decorated = section.items.map((item, index) => ({
    item,
    index,
    keys: keysFor(item, section.fields),
  }));
  decorated.sort((x, y) => {
    if (x.keys && y.keys) return compareByDatesDesc(x.keys, y.keys) || x.index - y.index;
    if (x.keys) return -1;
    if (y.keys) return 1;
    return x.index - y.index;
  });
  return decorated.map((d) => d.item);
}
