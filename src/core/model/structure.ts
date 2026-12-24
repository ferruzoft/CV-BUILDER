/**
 * Structure editing from the UI: sections and fields are DATA, so users can create, rename, reorder,
 * duplicate, hide, delete and change their types without code — and without losing data:
 *
 *   - Changing a section's type keeps every field and value (it only adds the fields the new type needs).
 *   - Changing a field's type (or making it non-translatable) converts each value. When a value cannot be
 *     converted exactly, the original field is kept HIDDEN with all its values ("… (original)"), so
 *     nothing is lost even if the user never undoes the change.
 *   - Every change can be previewed first (`plan…` functions return the impact without applying it) and
 *     undone (the editor keeps a history of documents).
 *
 * Pure and immutable, like the rest of src/core.
 */
import { isPartialDate, RANGE_SEPARATOR } from '../dates/partial-date';
import { LOCALE_CODE_PATTERN, type LocaleCode, type LocalizedText } from '../i18n/locales';
import { normalizeRating } from '../rating/rating';
import { orderedItems } from '../sorting/entries';
import { omitKey } from '../util/object';
import { newId, uniqueId } from './ids';
import { itemValue } from './item-value';
import {
  defaultFieldsForType,
  field as makeField,
  fields as presetFields,
  sectionPresets,
  STANDARD_SECTION_ORDER,
  type SectionPresetId,
} from './presets';
import {
  TRANSLATABLE_FIELD_TYPES,
  type CvDocument,
  type FieldDefinition,
  type FieldRole,
  type FieldType,
  type Section,
  type SectionType,
} from './schema';

type Doc = CvDocument;

function withSection(doc: Doc, sectionId: string, update: (s: Section) => Section): Doc {
  return { ...doc, sections: doc.sections.map((s) => (s.id === sectionId ? update(s) : s)) };
}

function moveInArray<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  if (from < 0 || from >= copy.length) return copy;
  const target = Math.max(0, Math.min(copy.length - 1, to));
  const [moved] = copy.splice(from, 1);
  if (moved !== undefined) copy.splice(target, 0, moved);
  return copy;
}

function defaultText(text: LocalizedText | undefined, doc: Doc): string {
  return text?.[doc.locales.default] ?? Object.values(text ?? {}).find((v) => v.trim() !== '') ?? '';
}

// ================================================================== sections

/** A new, empty custom section of a type, appended at the end. */
export function addSection(
  doc: Doc,
  type: SectionType,
  title: LocalizedText,
): { doc: Doc; sectionId: string } {
  const id = uniqueId(
    defaultText(title, doc) || type,
    doc.sections.map((s) => s.id),
  );
  const fields = defaultFieldsForType(type);
  const section: Section = {
    id,
    title,
    type,
    visible: true,
    sortMode: fields.some((f) => f.type === 'dateRange' || f.type === 'date') ? 'auto' : 'manual',
    fields,
    items: [],
  };
  return { doc: { ...doc, sections: [...doc.sections, section] }, sectionId: id };
}

/**
 * A standard section (summary, experience, education…) from its preset — with its role, so themes and the
 * readiness score recognize it — placed where the standard order puts it among the sections already there.
 */
export function addStandardSection(doc: Doc, presetId: SectionPresetId): { doc: Doc; sectionId: string } {
  const base = sectionPresets[presetId]();
  const section: Section = {
    ...base,
    id: uniqueId(
      base.id,
      doc.sections.map((s) => s.id),
    ),
  };
  const rank = (role: string | undefined) =>
    STANDARD_SECTION_ORDER.findIndex((id) => sectionPresets[id]().role === role);
  const mine = rank(base.role);
  const before = doc.sections.findIndex((s) => rank(s.role) > mine);
  const sections = [...doc.sections];
  sections.splice(before < 0 ? sections.length : before, 0, section);
  return { doc: { ...doc, sections }, sectionId: section.id };
}

/** A copy of a section (fields and items) placed right after it. Titles get `suffix` in every language. */
export function duplicateSection(
  doc: Doc,
  sectionId: string,
  suffix = ' (2)',
): { doc: Doc; sectionId: string } | null {
  const index = doc.sections.findIndex((s) => s.id === sectionId);
  const source = doc.sections[index];
  if (!source) return null;
  const id = uniqueId(
    `${source.id}-copy`,
    doc.sections.map((s) => s.id),
  );
  const copy: Section = {
    ...structuredClone(source),
    id,
    title: Object.fromEntries(Object.entries(source.title).map(([l, t]) => [l, `${t}${suffix}`])),
  };
  // A copy has its own identity: theme placement by role stays with the original.
  delete copy.role;
  const sections = [...doc.sections];
  sections.splice(index + 1, 0, copy);
  return { doc: { ...doc, sections }, sectionId: id };
}

export interface SectionRemovalImpact {
  items: number;
  /** Variants that customize this section (their settings for it are removed too). */
  variants: string[];
}

export function planRemoveSection(doc: Doc, sectionId: string): SectionRemovalImpact {
  const section = doc.sections.find((s) => s.id === sectionId);
  return {
    items: section?.items.length ?? 0,
    variants: doc.variants
      .filter(
        (v) =>
          v.sections?.[sectionId] !== undefined ||
          (v.textOverrides ?? []).some((o) => o.sectionId === sectionId),
      )
      .map((v) => v.name),
  };
}

/** Removes a section and every variant setting that refers to it. (The editor can undo it.) */
export function removeSection(doc: Doc, sectionId: string): Doc {
  return {
    ...doc,
    sections: doc.sections.filter((s) => s.id !== sectionId),
    variants: doc.variants.map((v) => {
      const next = { ...v };
      if (v.sections?.[sectionId]) next.sections = omitKey(v.sections, sectionId);
      if (v.sectionOrder) next.sectionOrder = v.sectionOrder.filter((id) => id !== sectionId);
      if (v.textOverrides) next.textOverrides = v.textOverrides.filter((o) => o.sectionId !== sectionId);
      return next;
    }),
  };
}

/** Moves a section to an index of the document order (drag and drop) . */
export function moveSectionTo(doc: Doc, sectionId: string, toIndex: number): Doc {
  const from = doc.sections.findIndex((s) => s.id === sectionId);
  if (from < 0 || from === toIndex) return doc;
  return { ...doc, sections: moveInArray(doc.sections, from, toIndex) };
}

/**
 * Moves an item to a position of the order the editor SHOWS (automatic by date, or manual). The shown
 * order becomes the stored, manual order first, so the move is exactly what the user dragged.
 */
export function moveItemToDisplayed(doc: Doc, sectionId: string, itemId: string, toIndex: number): Doc {
  return withSection(doc, sectionId, (s) => {
    const shown = orderedItems(s);
    const from = shown.findIndex((i) => i.id === itemId);
    if (from < 0 || (from === toIndex && s.sortMode === 'manual')) return s;
    return { ...s, sortMode: 'manual', items: moveInArray(shown, from, toIndex) };
  });
}

export function moveItemTo(doc: Doc, sectionId: string, itemId: string, toIndex: number): Doc {
  return withSection(doc, sectionId, (s) => {
    const from = s.items.findIndex((i) => i.id === itemId);
    // Dragging an item makes the order manual (the automatic order would undo the move).
    return from < 0 || from === toIndex
      ? s
      : { ...s, sortMode: 'manual', items: moveInArray(s.items, from, toIndex) };
  });
}

/** Fields a section of `type` must have; added (empty) when the type changes. */
function requiredFieldsFor(type: SectionType, fields: readonly FieldDefinition[]): FieldDefinition[] {
  const taken = fields.map((f) => f.id);
  const add: FieldDefinition[] = [];
  if (type === 'ratedList' && !fields.some((f) => f.type === 'rating')) {
    add.push({ ...presetFields.rating(), id: uniqueId('rating', taken) });
  }
  if (type === 'links' && !fields.some((f) => f.type === 'url')) {
    add.push({ ...presetFields.url(), id: uniqueId('url', taken) });
  }
  return add;
}

/** Field ids a section type shows with its default layout (the others are kept, just not printed). */
export function fieldsShownByType(type: SectionType, fields: readonly FieldDefinition[]): string[] {
  const visible = fields.filter((f) => f.visible);
  if (type === 'entries') return visible.map((f) => f.id);
  const first = visible.find((f) => f.type === 'text' || f.type === 'longText');
  const byRole = (role: FieldRole) => visible.find((f) => f.role === role)?.id;
  const ids = new Set<string>();
  const add = (id: string | undefined) => {
    if (id) ids.add(id);
  };
  switch (type) {
    case 'text':
      add(byRole('body') ?? first?.id);
      break;
    case 'list':
    case 'tags':
      add(byRole('title') ?? first?.id);
      break;
    case 'ratedList':
      add(byRole('title') ?? first?.id);
      add(byRole('level'));
      add(visible.find((f) => f.type === 'rating')?.id);
      break;
    case 'keyValue':
    case 'links':
      add(byRole('title') ?? first?.id);
      add(visible.find((f) => f.type === 'url')?.id ?? visible.find((f) => f.id !== first?.id)?.id);
      break;
  }
  return [...ids];
}

export interface SectionTypeChangeImpact {
  items: number;
  /** Labels (default language) of fields added because the new type needs them. */
  addedFields: string[];
  /** Fields kept with their values but not printed by the new type's layout. */
  notShown: string[];
}

export function planSectionTypeChange(
  doc: Doc,
  sectionId: string,
  type: SectionType,
): SectionTypeChangeImpact {
  const section = doc.sections.find((s) => s.id === sectionId);
  if (!section) return { items: 0, addedFields: [], notShown: [] };
  const added = requiredFieldsFor(type, section.fields);
  const all = [...section.fields, ...added];
  const shown = new Set(fieldsShownByType(type, all));
  return {
    items: section.items.length,
    addedFields: added.map((f) => defaultText(f.label, doc)),
    notShown: section.fields
      .filter((f) => f.visible && !shown.has(f.id))
      .map((f) => defaultText(f.label, doc) || f.id),
  };
}

/** Changes a section's type. Every field and value is kept; fields the type needs are added. */
export function changeSectionType(doc: Doc, sectionId: string, type: SectionType): Doc {
  return withSection(doc, sectionId, (s) =>
    s.type === type ? s : { ...s, type, fields: [...s.fields, ...requiredFieldsFor(type, s.fields)] },
  );
}

// ================================================================== fields

/** Role a new field gets so themes can lay it out (the user can change it). */
export function suggestedRole(type: FieldType, fields: readonly FieldDefinition[]): FieldRole | undefined {
  const used = new Set(fields.map((f) => f.role));
  const firstFree = (...roles: FieldRole[]) => roles.find((r) => !used.has(r));
  switch (type) {
    case 'text':
      return firstFree('title', 'subtitle', 'organization') ?? 'detail';
    case 'longText':
      return firstFree('body') ?? 'detail';
    case 'dateRange':
      return firstFree('period') ?? 'detail';
    case 'date':
      return firstFree('date') ?? 'detail';
    case 'url':
      return firstFree('url') ?? 'detail';
    case 'list':
      return firstFree('bullets');
    case 'tags':
      return 'tags';
    case 'rating':
      return firstFree('rating');
    case 'select':
      return firstFree('status', 'level') ?? 'detail';
    case 'number':
      return 'detail';
  }
}

function fieldDefaults(
  type: FieldType,
  defaultLocale: LocaleCode,
  existing?: FieldDefinition,
): Partial<FieldDefinition> {
  const out: Partial<FieldDefinition> = {
    translatable: TRANSLATABLE_FIELD_TYPES.includes(type) ? (existing?.translatable ?? true) : false,
  };
  if (type === 'rating') out.max = existing?.max ?? 5;
  if (type === 'select') {
    out.options = existing?.options?.length
      ? existing.options
      : [{ id: 'option-1', label: { [defaultLocale]: 'Option 1' } }];
  }
  return out;
}

export function addField(
  doc: Doc,
  sectionId: string,
  type: FieldType,
  label: LocalizedText,
): { doc: Doc; fieldId: string } {
  const section = doc.sections.find((s) => s.id === sectionId);
  if (!section) return { doc, fieldId: '' };
  const id = uniqueId(
    defaultText(label, doc) || type,
    section.fields.map((f) => f.id),
  );
  const role = suggestedRole(type, section.fields);
  const definition: FieldDefinition = {
    ...makeField({ id, label, type, translatable: false }),
    ...fieldDefaults(type, doc.locales.default),
    ...(role ? { role } : {}),
  };
  return {
    doc: withSection(doc, sectionId, (s) => ({ ...s, fields: [...s.fields, definition] })),
    fieldId: id,
  };
}

export type FieldPatch = Partial<
  Pick<FieldDefinition, 'label' | 'required' | 'visible' | 'role' | 'options' | 'max'>
>;

/** Label, requirement, visibility, role, options: changes that never touch values. */
export function updateField(doc: Doc, sectionId: string, fieldId: string, patch: FieldPatch): Doc {
  return withSection(doc, sectionId, (s) => ({
    ...s,
    fields: s.fields.map((f) => {
      if (f.id !== fieldId) return f;
      const next = { ...f, ...patch };
      if (patch.role === undefined && 'role' in patch) delete next.role;
      return next;
    }),
  }));
}

export function moveFieldTo(doc: Doc, sectionId: string, fieldId: string, toIndex: number): Doc {
  return withSection(doc, sectionId, (s) => {
    const from = s.fields.findIndex((f) => f.id === fieldId);
    return from < 0 || from === toIndex ? s : { ...s, fields: moveInArray(s.fields, from, toIndex) };
  });
}

export function duplicateField(
  doc: Doc,
  sectionId: string,
  fieldId: string,
  suffix = ' (2)',
): { doc: Doc; fieldId: string } {
  const section = doc.sections.find((s) => s.id === sectionId);
  const index = section?.fields.findIndex((f) => f.id === fieldId) ?? -1;
  const source = section?.fields[index];
  if (!section || !source) return { doc, fieldId: '' };
  const id = uniqueId(
    `${fieldId}-copy`,
    section.fields.map((f) => f.id),
  );
  const copy: FieldDefinition = {
    ...structuredClone(source),
    id,
    label: Object.fromEntries(Object.entries(source.label).map(([l, t]) => [l, `${t}${suffix}`])),
  };
  // Two fields with the same role would compete for the same place in the layout.
  delete copy.role;
  const fields = [...section.fields];
  fields.splice(index + 1, 0, copy);
  return {
    doc: withSection(doc, sectionId, (s) => ({
      ...s,
      fields,
      items: s.items.map((i) =>
        itemValue(i, fieldId) === undefined
          ? i
          : { ...i, values: { ...i.values, [id]: structuredClone(itemValue(i, fieldId)) } },
      ),
    })),
    fieldId: id,
  };
}

export function planRemoveField(doc: Doc, sectionId: string, fieldId: string): { itemsWithValue: number } {
  const section = doc.sections.find((s) => s.id === sectionId);
  const field = section?.fields.find((f) => f.id === fieldId);
  if (!section || !field) return { itemsWithValue: 0 };
  return { itemsWithValue: section.items.filter((i) => !isEmptyValue(itemValue(i, fieldId))).length };
}

/** Removes a field and its values (the editor can undo it). Required: at least one field remains. */
export function removeField(doc: Doc, sectionId: string, fieldId: string): Doc {
  return {
    ...withSection(doc, sectionId, (s) =>
      s.fields.length <= 1
        ? s
        : {
            ...s,
            fields: s.fields.filter((f) => f.id !== fieldId),
            items: s.items.map((i) => ({ ...i, values: omitKey(i.values, fieldId) })),
          },
    ),
    variants: doc.variants.map((v) =>
      v.textOverrides
        ? {
            ...v,
            textOverrides: v.textOverrides.filter(
              (o) => !(o.sectionId === sectionId && o.fieldId === fieldId),
            ),
          }
        : v,
    ),
  };
}

// ================================================================== value conversion

/** Texts by language ('*' = not translatable), each a list of lines/entries. */
type Neutral = Record<string, string[]>;

const ANY = '*';

function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.every(isEmptyValue);
  if (typeof value === 'object') return Object.values(value).every(isEmptyValue);
  return false;
}

/** The texts of a value per language; what is not under a language code was never shown, and is left out. */
function byLanguage(value: object): [string, unknown][] {
  return Object.entries(value).filter(([l]) => LOCALE_CODE_PATTERN.test(l));
}

function decode(value: unknown, field: FieldDefinition): Neutral {
  // Scalars only: numbers and booleans become text; objects never reach here as values to print.
  const str = (v: unknown): string =>
    typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '';
  switch (field.type) {
    case 'text':
    case 'longText':
      return field.translatable && typeof value === 'object' && value !== null
        ? Object.fromEntries(byLanguage(value).map(([l, v]) => [l, [str(v)]]))
        : { [ANY]: [str(value)] };
    case 'list':
      if (!Array.isArray(value)) return {};
      if (!field.translatable) return { [ANY]: value.map(str) };
      return value.reduce<Neutral>((acc, entry: unknown) => {
        if (typeof entry === 'object' && entry !== null) {
          for (const [l, v] of byLanguage(entry)) (acc[l] ??= []).push(str(v));
        }
        return acc;
      }, {});
    case 'tags':
      if (!field.translatable) return { [ANY]: Array.isArray(value) ? value.map(str) : [] };
      return typeof value === 'object' && value !== null
        ? Object.fromEntries(byLanguage(value).map(([l, v]) => [l, Array.isArray(v) ? v.map(str) : []]))
        : {};
    case 'dateRange': {
      const r = value as { start?: string | null; end?: string | null } | undefined;
      return r ? { [ANY]: [[r.start ?? '', r.end ?? ''].join(RANGE_SEPARATOR).trim()] } : {};
    }
    case 'select': {
      const option = field.options?.find((o) => o.id === value);
      return option ? Object.fromEntries(Object.entries(option.label).map(([l, v]) => [l, [v]])) : {};
    }
    default:
      return value === undefined || value === null ? {} : { [ANY]: [str(value)] };
  }
}

interface Encoded {
  value: unknown;
  /** False when information was dropped (other languages, text that is not a date…). */
  exact: boolean;
}

function pick(neutral: Neutral, locale: LocaleCode): string[] {
  return neutral[locale] ?? neutral[ANY] ?? Object.values(neutral)[0] ?? [];
}

/** True when the texts for other languages say the same as `locale` (or there are none). */
function singleLanguage(neutral: Neutral, locale: LocaleCode): boolean {
  const own = pick(neutral, locale).join('\n');
  return Object.values(neutral).every((list) => list.join('\n') === own || list.join('').trim() === '');
}

function encode(
  neutral: Neutral,
  to: FieldDefinition,
  ctx: { defaultLocale: LocaleCode; locales: LocaleCode[] },
): Encoded {
  const keys = Object.keys(neutral);
  if (keys.length === 0) return { value: undefined, exact: true };
  const forLocales = (each: (lines: string[]) => unknown): Record<string, unknown> =>
    neutral[ANY] !== undefined
      ? { [ctx.defaultLocale]: each(neutral[ANY]) }
      : Object.fromEntries(Object.entries(neutral).map(([l, lines]) => [l, each(lines)]));
  const one = pick(neutral, ctx.defaultLocale).join('\n').trim();
  const monolingual = singleLanguage(neutral, ctx.defaultLocale);

  switch (to.type) {
    case 'text':
    case 'longText':
      return to.translatable
        ? { value: forLocales((lines) => lines.join('\n')), exact: true }
        : { value: one, exact: monolingual };
    case 'list': {
      const split = (lines: string[]) =>
        lines
          .flatMap((l) => l.split('\n'))
          .map((l) => l.trim())
          .filter((l) => l !== '');
      if (!to.translatable) return { value: split(pick(neutral, ctx.defaultLocale)), exact: monolingual };
      // Language by language and not line by line: a text may have thousands of either (SA-20261223-25).
      const entries: LocalizedText[] = [];
      for (const [locale, list] of Object.entries(forLocales(split) as Record<string, string[]>)) {
        list.forEach((line, i) => {
          (entries[i] ??= {})[locale] = line;
        });
      }
      return { value: entries, exact: true };
    }
    case 'tags': {
      const split = (lines: string[]) =>
        lines
          .flatMap((l) => l.split(/[\n,]/))
          .map((l) => l.trim())
          .filter((l) => l !== '');
      return to.translatable
        ? { value: forLocales(split), exact: true }
        : { value: split(pick(neutral, ctx.defaultLocale)), exact: monolingual };
    }
    case 'date': {
      const [start] = one.split(RANGE_SEPARATOR.trim()).map((p) => p.trim());
      const date = start && isPartialDate(start) ? start : undefined;
      return { value: date, exact: date !== undefined && date === one && monolingual };
    }
    case 'dateRange': {
      const parts = one.split(RANGE_SEPARATOR.trim()).map((p) => p.trim());
      const start = parts[0] && isPartialDate(parts[0]) ? parts[0] : null;
      const end = parts[1] && isPartialDate(parts[1]) ? parts[1] : parts.length === 1 ? start : null;
      if (start === null && end === null) return { value: undefined, exact: one === '' && monolingual };
      const rebuilt = [start ?? '', end ?? ''].join(RANGE_SEPARATOR).trim();
      return {
        value: { start, end },
        exact: monolingual && (rebuilt === one || (parts.length === 1 && start === one)),
      };
    }
    case 'url':
      return { value: one, exact: monolingual && !one.includes('\n') };
    case 'number': {
      const n = Number(one.replace(',', '.'));
      return one !== '' && Number.isFinite(n)
        ? { value: n, exact: monolingual && String(n) === one.replace(',', '.') }
        : { value: undefined, exact: one === '' && monolingual };
    }
    case 'rating': {
      const n = Number(one.replace(',', '.'));
      if (one === '' || !Number.isFinite(n)) return { value: undefined, exact: one === '' && monolingual };
      const r = normalizeRating(n, to.max ?? 5);
      return { value: r, exact: monolingual && r === n };
    }
    case 'select': {
      const option = (to.options ?? []).find((o) =>
        Object.values(o.label).some((label) => label.trim().toLowerCase() === one.toLowerCase()),
      );
      if (!option) return { value: undefined, exact: one === '' && monolingual };
      // Exact when every language's text is that option's label in the same language.
      const same = Object.entries(neutral).every(
        ([l, lines]) =>
          l === ANY ||
          lines.join('\n').trim() === '' ||
          (option.label[l] ?? '').trim().toLowerCase() === lines.join('\n').trim().toLowerCase(),
      );
      return { value: option.id, exact: same && (neutral[ANY] === undefined || monolingual) };
    }
  }
}

/** Options for a select field built from the distinct values a field holds (so text → select is exact). */
function optionsFrom(
  section: Section,
  from: FieldDefinition,
  defaultLocale: LocaleCode,
): FieldDefinition['options'] {
  const seen = new Map<string, LocalizedText>();
  for (const item of section.items) {
    const neutral = decode(itemValue(item, from.id), from);
    const key = pick(neutral, defaultLocale).join(' ').trim();
    if (key === '' || seen.has(key.toLowerCase())) continue;
    seen.set(
      key.toLowerCase(),
      neutral[ANY] !== undefined
        ? { [defaultLocale]: key }
        : Object.fromEntries(Object.entries(neutral).map(([l, v]) => [l, v.join(' ').trim()])),
    );
  }
  const taken: string[] = [];
  return [...seen.values()].map((label) => {
    const id = uniqueId(label[defaultLocale] ?? Object.values(label)[0] ?? 'option', taken);
    taken.push(id);
    return { id, label };
  });
}

export interface FieldChangeImpact {
  items: number;
  /** Items whose value carried content. */
  withValue: number;
  /** Items whose value could not be converted exactly (they keep the original in a hidden field). */
  inexact: { itemId: string; before: string }[];
  /** Id of the hidden field that will keep the original values, or null when nothing is lost. */
  keepsOriginalAs: string | null;
}

interface FieldChange {
  doc: Doc;
  impact: FieldChangeImpact;
}

function convertField(
  doc: Doc,
  sectionId: string,
  fieldId: string,
  target: Partial<FieldDefinition>,
): FieldChange {
  const section = doc.sections.find((s) => s.id === sectionId);
  const from = section?.fields.find((f) => f.id === fieldId);
  const empty = { items: 0, withValue: 0, inexact: [], keepsOriginalAs: null };
  if (!section || !from) return { doc, impact: empty };
  const type = target.type ?? from.type;
  let to: FieldDefinition = {
    ...from,
    ...fieldDefaults(type, doc.locales.default, from),
    ...target,
    type,
  };
  if (!TRANSLATABLE_FIELD_TYPES.includes(type)) to.translatable = false;
  // Option labels are per language: as text they stay translatable so no language is dropped.
  else if (from.type === 'select' && target.translatable === undefined) to.translatable = true;
  if (type === 'select' && from.type !== 'select') {
    // Options from the values in use; a field with no values keeps the default option (a select needs one).
    const built = optionsFrom(section, from, doc.locales.default);
    if (built && built.length > 0) to.options = built;
  }
  if (type !== 'select') delete to.options;
  if (type !== 'rating') delete to.max;
  if (to.role && suggestedRole(type, []) !== undefined && from.type !== type) {
    // Keep a role only if it still makes sense for the new type (e.g. not "rating" on a text field).
    const fits: Record<FieldType, FieldRole[]> = {
      text: [
        'title',
        'subtitle',
        'organization',
        'location',
        'label',
        'shortTitle',
        'detail',
        'level',
        'status',
      ],
      longText: ['body', 'detail'],
      date: ['date', 'detail'],
      dateRange: ['period', 'detail'],
      url: ['url', 'detail'],
      number: ['detail'],
      rating: ['rating'],
      tags: ['tags', 'detail'],
      list: ['bullets', 'detail'],
      select: ['status', 'level', 'detail'],
    };
    if (!fits[type].includes(to.role))
      to = {
        ...to,
        role:
          suggestedRole(
            type,
            section.fields.filter((f) => f.id !== fieldId),
          ) ?? 'detail',
      };
  }
  const ctx = { defaultLocale: doc.locales.default, locales: doc.locales.available };

  const inexact: FieldChangeImpact['inexact'] = [];
  let withValue = 0;
  const converted = section.items.map((item) => {
    const before = itemValue(item, fieldId);
    if (isEmptyValue(before)) return { item, value: undefined };
    withValue++;
    const neutral = decode(before, from);
    const { value, exact } = encode(neutral, to, ctx);
    if (!exact)
      inexact.push({ itemId: item.id, before: pick(neutral, doc.locales.default).join(' ').slice(0, 80) });
    return { item, value };
  });

  const backupId =
    inexact.length > 0
      ? uniqueId(
          `${fieldId}-original`,
          section.fields.map((f) => f.id),
        )
      : null;
  const backup: FieldDefinition | null = backupId
    ? {
        ...structuredClone(from),
        id: backupId,
        visible: false,
        required: false,
        label: Object.fromEntries(Object.entries(from.label).map(([l, t]) => [l, `${t} (original)`])),
      }
    : null;
  if (backup) delete backup.role;

  const next = withSection(doc, sectionId, (s) => {
    const fieldsList = s.fields.flatMap((f) => (f.id === fieldId ? (backup ? [to, backup] : [to]) : [f]));
    return {
      ...s,
      fields: fieldsList,
      items: s.items.map((item, i) => {
        const value = converted[i]?.value;
        const values =
          value === undefined ? omitKey(item.values, fieldId) : { ...item.values, [fieldId]: value };
        const before = itemValue(item, fieldId);
        if (backupId && !isEmptyValue(before)) values[backupId] = structuredClone(before);
        return { ...item, values };
      }),
    };
  });
  return {
    doc: next,
    impact: { items: section.items.length, withValue, inexact, keepsOriginalAs: backupId },
  };
}

/** What changing a field's type would do (nothing is applied). */
export function planFieldTypeChange(
  doc: Doc,
  sectionId: string,
  fieldId: string,
  type: FieldType,
): FieldChangeImpact {
  return convertField(doc, sectionId, fieldId, { type }).impact;
}

export function changeFieldType(doc: Doc, sectionId: string, fieldId: string, type: FieldType): FieldChange {
  return convertField(doc, sectionId, fieldId, { type });
}

/** Making a field non-translatable keeps the default language; other languages go to the hidden copy. */
export function planFieldTranslatable(
  doc: Doc,
  sectionId: string,
  fieldId: string,
  translatable: boolean,
): FieldChangeImpact {
  return convertField(doc, sectionId, fieldId, { translatable }).impact;
}

export function setFieldTranslatable(
  doc: Doc,
  sectionId: string,
  fieldId: string,
  translatable: boolean,
): FieldChange {
  return convertField(doc, sectionId, fieldId, { translatable });
}

/** A fresh id for a select option. */
export function newOptionId(field: FieldDefinition): string {
  return newId(
    'option',
    (field.options ?? []).map((o) => o.id),
  );
}
