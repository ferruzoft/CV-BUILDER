import type { SectionItem } from './schema';

/**
 * The value an item holds for a field, or undefined. Not `item.values[fieldId]`: a field may be called `constructor`
 * (the word for a builder in Spanish and Portuguese), which every object answers with something of its own.
 */
export function itemValue(item: Pick<SectionItem, 'values'>, fieldId: string): unknown {
  return Object.hasOwn(item.values, fieldId) ? item.values[fieldId] : undefined;
}
