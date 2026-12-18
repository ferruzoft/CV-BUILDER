import { describe, expect, it } from 'vitest';
import { fieldValueSchema, hasValue, initialValue, itemValuesSchema } from '@core/model/field-values';
import { field } from '@core/model/presets';
import { fieldDefinitionSchema, type FieldDefinition } from '@core/model/schema';

const ok = (f: FieldDefinition, v: unknown) => fieldValueSchema(f).safeParse(v).success;

describe('fieldValueSchema: definitions turned into Zod validators at runtime', () => {
  it('text: LocalizedText when translatable, string otherwise', () => {
    const t = field({ id: 'a', label: {}, type: 'text', translatable: true });
    expect(ok(t, { en: 'x', es: 'y' })).toBe(true);
    expect(ok(t, 'x')).toBe(false);
    expect(ok(t, { EN: 'x' })).toBe(false);
    const plain = field({ id: 'a', label: {}, type: 'text' });
    expect(ok(plain, 'x')).toBe(true);
    expect(ok(plain, { en: 'x' })).toBe(false);
  });

  it('list and tags', () => {
    expect(
      ok(field({ id: 'a', label: {}, type: 'list', translatable: true }), [{ en: 'a' }, { es: 'b' }]),
    ).toBe(true);
    expect(ok(field({ id: 'a', label: {}, type: 'list' }), ['a', 'b'])).toBe(true);
    expect(ok(field({ id: 'a', label: {}, type: 'tags', translatable: true }), { en: ['a'], es: [] })).toBe(
      true,
    );
    expect(ok(field({ id: 'a', label: {}, type: 'tags' }), ['Java', 'C#'])).toBe(true);
  });

  it('date and dateRange accept yyyy and yyyy-mm, with end:null = current', () => {
    const d = field({ id: 'a', label: {}, type: 'date' });
    expect(ok(d, '2014')).toBe(true);
    expect(ok(d, '2014-07')).toBe(true);
    expect(ok(d, '07/2014')).toBe(false);
    const r = field({ id: 'a', label: {}, type: 'dateRange' });
    expect(ok(r, { start: '2014', end: '2016-01' })).toBe(true);
    expect(ok(r, { start: '2025-06', end: null })).toBe(true);
    expect(ok(r, { start: '2020-05', end: '2020-02' })).toBe(false);
    expect(ok(r, { start: '2020', end: '2020-02' })).toBe(true);
    expect(ok(r, { start: '2020' })).toBe(false);
  });

  it('rating: 0..max in half steps', () => {
    const r = field({ id: 'a', label: {}, type: 'rating', max: 5 });
    for (const v of [0, 0.5, 2.5, 4.5, 5]) expect(ok(r, v)).toBe(true);
    for (const v of [-0.5, 5.5, 2.3, '3']) expect(ok(r, v)).toBe(false);
  });

  it('select only accepts declared options', () => {
    const s = field({
      id: 's',
      label: {},
      type: 'select',
      options: [
        { id: 'a', label: {} },
        { id: 'b', label: {} },
      ],
    });
    expect(ok(s, 'a')).toBe(true);
    expect(ok(s, 'c')).toBe(false);
  });

  it('number', () => {
    expect(ok(field({ id: 'n', label: {}, type: 'number' }), 3.2)).toBe(true);
    expect(ok(field({ id: 'n', label: {}, type: 'number' }), Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe('itemValuesSchema', () => {
  const fields = [
    field({ id: 'name', label: {}, type: 'text', translatable: true }),
    field({ id: 'rating', label: {}, type: 'rating', max: 5 }),
  ];

  it('validates every field and tolerates values of deleted fields', () => {
    expect(itemValuesSchema(fields).safeParse({ name: { en: 'x' }, rating: 2.5, orphan: 1 }).success).toBe(
      true,
    );
    expect(itemValuesSchema(fields).safeParse({ rating: 7 }).success).toBe(false);
  });

  it('treats every field as optional at the shape level', () => {
    expect(itemValuesSchema(fields).safeParse({}).success).toBe(true);
  });
});

describe('field definitions', () => {
  it('only some types can be translatable', () => {
    const bad = { id: 'x', label: {}, type: 'rating', translatable: true, required: false, visible: true };
    expect(fieldDefinitionSchema.safeParse(bad).success).toBe(false);
  });

  it('select needs options', () => {
    const bad = { id: 'x', label: {}, type: 'select', translatable: false, required: false, visible: true };
    expect(fieldDefinitionSchema.safeParse(bad).success).toBe(false);
  });
});

describe('initialValue and hasValue', () => {
  it('uses a valid default value, ignores an invalid one', () => {
    const withDefault = field({ id: 's', label: {}, type: 'rating', defaultValue: 3 });
    expect(initialValue(withDefault)).toBe(3);
    const invalidDefault = field({ id: 's', label: {}, type: 'rating', defaultValue: 9 });
    expect(initialValue(invalidDefault)).toBeUndefined();
  });

  it('new values have the right empty shape', () => {
    expect(initialValue(field({ id: 'a', label: {}, type: 'text', translatable: true }))).toEqual({});
    expect(initialValue(field({ id: 'a', label: {}, type: 'list', translatable: true }))).toEqual([]);
    expect(initialValue(field({ id: 'a', label: {}, type: 'dateRange' }))).toBeUndefined();
  });

  it('detects content per locale', () => {
    const t = field({ id: 'a', label: {}, type: 'text', translatable: true });
    expect(hasValue(t, { en: 'x', es: '  ' }, 'en')).toBe(true);
    expect(hasValue(t, { en: 'x', es: '  ' }, 'es')).toBe(false);
    expect(hasValue(t, {})).toBe(false);
    const rating = field({ id: 'r', label: {}, type: 'rating' });
    expect(hasValue(rating, 0)).toBe(true);
    expect(hasValue(rating, undefined)).toBe(false);
  });
});
