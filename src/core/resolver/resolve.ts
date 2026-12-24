/**
 * RESOLVER: document + variant + language → ResolvedCv (only what is shown, translated,
 * filtered, ordered and formatted). Pure function; see ./types.ts.
 */
import { resolveIcon, type RatingIcon, type ResolvedRatingIcon } from '../rating/icon';
import {
  formatDateRange,
  formatPartialDate,
  parsePartialDate,
  presentLabel,
  type DateRange,
} from '../dates/partial-date';
import { isFilled, type LocaleCode, type LocalizedList, type LocalizedText } from '../i18n/locales';
import { variantMetadata } from '../metadata/propose';
import { presetTitleForRole } from '../model/presets';
import type {
  CvDocument,
  FieldDefinition,
  FieldRole,
  Section,
  SectionItem,
  TextOverride,
} from '../model/schema';
import { DEFAULT_RATING_MAX, normalizeRating, ratingLevel } from '../rating/rating';
import { orderedItems } from '../sorting/entries';
import type { RatingStyle, Variant } from '../variants/schema';
import type {
  MissingTranslation,
  ResolvedCv,
  ResolvedField,
  ResolvedItem,
  ResolvedLink,
  ResolvedSection,
} from './types';

export interface ResolveOptions {
  /** The theme's default rating style (the variant can override it). */
  themeRatingStyle?: RatingStyle;
  /** The theme's default rating icon id, for the icon style (the variant can override it). */
  themeRatingIcon?: string;
  /** The user's rating icons (ADR 0024). Without the chosen icon, the icon style falls back to stars. */
  ratingIcons?: readonly RatingIcon[];
  /** Theme-specific headings by section role; applied only while the title is still the preset default. */
  titleAliases?: Record<string, LocalizedText>;
  /** Export time ({fecha} in metadata templates). */
  now?: Date;
}

export const HEADLINE_SEPARATOR = ' · ';

/**
 * A plain e-mail address: no spaces, no second `@`, nothing a mail program would read as a parameter (`?attach=`)
 * and nothing Markdown would read as link syntax (SA-20261223-08).
 */
const PLAIN_EMAIL = /^[^\s@<>()[\]\\,;:"?&/]+@[^\s@<>()[\]\\,;:"?&/]+$/;

export function toLink(label: string, url: string): ResolvedLink {
  const trimmed = url.trim();
  let safe: boolean;
  try {
    const parsed = new URL(trimmed);
    safe =
      (parsed.protocol === 'https:' && parsed.username === '' && parsed.password === '') ||
      (parsed.protocol === 'mailto:' && PLAIN_EMAIL.test(trimmed.slice('mailto:'.length)));
  } catch {
    safe = false;
  }
  const display = trimmed
    .replace(/^mailto:/i, '')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/$/, '');
  return { label, url: trimmed, display, safe };
}

/** The profile's e-mail as a link: a `mailto:` only when it is a plain address, otherwise shown as text. */
export function emailLink(email: string): ResolvedLink {
  const trimmed = email.trim();
  return { label: 'email', url: `mailto:${trimmed}`, display: trimmed, safe: PLAIN_EMAIL.test(trimmed) };
}

class TextResolver {
  readonly missing: MissingTranslation[] = [];
  constructor(
    readonly locale: LocaleCode,
    readonly fallback: LocaleCode,
  ) {}

  /** Text in the variant's locale; falls back to the default locale (recorded) and then to any locale. */
  text(value: LocalizedText | undefined, where: string): string {
    if (!value) return '';
    const own = value[this.locale];
    if (isFilled(own)) return own.trim();
    const candidates = [this.fallback, ...Object.keys(value)];
    for (const l of candidates) {
      const v = value[l];
      if (isFilled(v)) {
        this.missing.push({ where, fallback: l });
        return v.trim();
      }
    }
    return '';
  }

  list(value: LocalizedList | undefined, where: string): string[] {
    if (!value) return [];
    const own = (value[this.locale] ?? []).filter(isFilled);
    if (own.length > 0) return own;
    for (const l of [this.fallback, ...Object.keys(value)]) {
      const v = (value[l] ?? []).filter(isFilled);
      if (v.length > 0) {
        this.missing.push({ where, fallback: l });
        return v;
      }
    }
    return [];
  }
}

function endYear(item: SectionItem, fields: readonly FieldDefinition[]): number | 'current' | null {
  for (const f of fields) {
    const v = item.values[f.id];
    if (f.type === 'dateRange' && typeof v === 'object' && v !== null) {
      const end = (v as DateRange).end;
      return end === null ? 'current' : (parsePartialDate(end)?.year ?? null);
    }
  }
  for (const f of fields) {
    const v = item.values[f.id];
    if (f.type === 'date' && typeof v === 'string') return parsePartialDate(v)?.year ?? null;
  }
  return null;
}

type OverrideIndex = Map<string, Map<string, Map<string, LocalizedText>>>;

/**
 * The overrides written for `locale`, by section, item and field; the first one for a field counts. Read once per
 * item, so the work does not multiply items, fields and overrides (SA-20261223-25).
 */
function overridesFor(list: readonly TextOverride[], locale: LocaleCode): OverrideIndex {
  const index: OverrideIndex = new Map();
  for (const { sectionId, itemId, fieldId, value } of list) {
    if (!isFilled(value[locale] ?? '')) continue;
    const items = index.get(sectionId) ?? new Map<string, Map<string, LocalizedText>>();
    const fields = items.get(itemId) ?? new Map<string, LocalizedText>();
    if (!fields.has(fieldId)) fields.set(fieldId, value);
    items.set(itemId, fields);
    index.set(sectionId, items);
  }
  return index;
}

export function resolveCv(doc: CvDocument, variant: Variant, options: ResolveOptions = {}): ResolvedCv {
  const locale = variant.locale;
  const tr = new TextResolver(locale, doc.locales.default);
  const present = presentLabel(locale);
  const overrides = variant.sections ?? {};
  const textOverrides = overridesFor(variant.textOverrides ?? [], locale);

  // ------------------------------------------------------------ profile
  const headline = tr.text(doc.profile.headline, 'profile › headline');
  const profile = {
    name: doc.profile.name.trim(),
    headline,
    headlineParts: headline
      .split(HEADLINE_SEPARATOR)
      .map((p) => p.trim())
      .filter(isFilled),
    location: tr.text(doc.profile.location, 'profile › location'),
    phone: doc.profile.phone.trim(),
    email: doc.profile.email.trim(),
    links: doc.profile.links.filter((l) => isFilled(l.url)).map((l) => toLink(l.label, l.url)),
  };

  // ------------------------------------------------------------ fields
  function resolveField(section: Section, item: SectionItem, field: FieldDefinition): ResolvedField | null {
    const where = `${section.id} › ${item.id} › ${field.id}`;
    // A variant's text replaces the field only in the languages it was written for; other languages
    // keep the base text (falling back to the override's language would mix languages).
    const override = textOverrides.get(section.id)?.get(item.id)?.get(field.id);
    const raw = override ?? item.values[field.id];
    const label = tr.text(field.label, `${section.id} › field ${field.id}`);
    const base = { id: field.id, type: field.type, role: field.role, label };
    if (raw === undefined || raw === null) return null;

    switch (field.type) {
      case 'text':
      case 'longText': {
        const text =
          field.translatable || override
            ? tr.text(raw as LocalizedText, where)
            : typeof raw === 'string'
              ? raw.trim()
              : '';
        return isFilled(text) ? { ...base, text } : null;
      }
      case 'list': {
        const entries = Array.isArray(raw) ? (raw as unknown[]) : [];
        let list = entries
          .map((e, i) =>
            field.translatable ? tr.text(e as LocalizedText, `${where} #${i + 1}`) : String(e).trim(),
          )
          .filter(isFilled);
        const max = overrides[section.id]?.maxBullets;
        if (max !== undefined && field.role === 'bullets') list = list.slice(0, max);
        return list.length > 0 ? { ...base, text: list.join('; '), list } : null;
      }
      case 'tags': {
        const list = field.translatable
          ? tr.list(raw as LocalizedList, where)
          : (raw as string[]).map((s) => s.trim()).filter(isFilled);
        return list.length > 0 ? { ...base, text: list.join(', '), list } : null;
      }
      case 'date':
        return isFilled(raw as string) ? { ...base, text: formatPartialDate(raw as string, locale) } : null;
      case 'dateRange':
        return { ...base, text: formatDateRange(raw as DateRange, locale) };
      case 'url': {
        if (!isFilled(raw as string)) return null;
        const link = toLink(label, raw as string);
        return { ...base, text: link.display, url: link };
      }
      case 'number':
        return typeof raw === 'number' ? { ...base, text: String(raw) } : null;
      case 'rating': {
        const max = field.max ?? DEFAULT_RATING_MAX;
        const value = normalizeRating(raw as number, max);
        const level = ratingLevel(value, doc.ratingLevels, max);
        const levelLabel = level ? tr.text(level.label, `rating level ${level.id}`) : '';
        return {
          ...base,
          text: `${value}/${max}`,
          rating: { value, max, levelId: level?.id ?? '', levelLabel },
        };
      }
      case 'select': {
        const option = field.options?.find((o) => o.id === raw);
        const text = option ? tr.text(option.label, `${where} option`) : '';
        return isFilled(text) ? { ...base, text } : null;
      }
    }
  }

  function resolveItem(section: Section, item: SectionItem): ResolvedItem {
    const fields = section.fields
      .filter((f) => f.visible)
      .map((f) => resolveField(section, item, f))
      .filter((f): f is ResolvedField => f !== null);
    const byRole = (role: FieldRole) => fields.find((f) => f.role === role);
    const used = new Set<ResolvedField>();
    const take = (role: FieldRole): ResolvedField | undefined => {
      const f = byRole(role);
      if (f) used.add(f);
      return f;
    };
    const title = take('title');
    const shortTitle = take('shortTitle');
    const subtitle = take('subtitle');
    const organization = take('organization');
    const location = take('location');
    const period = take('period');
    const date = take('date');
    const body = take('body');
    const bullets = take('bullets');
    const level = take('level');
    const status = take('status');
    const rating = take('rating');
    const url = take('url');
    const rawOf = (f: ResolvedField | undefined): unknown => (f ? item.values[f.id] : undefined);
    const rawPeriod = rawOf(period) as DateRange | undefined;
    const rawDate = rawOf(date);
    const tags = fields.filter((f) => f.role === 'tags');
    tags.forEach((f) => used.add(f));
    return {
      id: item.id,
      fields,
      title: title?.text ?? '',
      shortTitle: shortTitle?.text ?? '',
      subtitle: subtitle?.text ?? '',
      organization: organization?.text ?? '',
      location: location?.text ?? '',
      dates: period?.text ?? date?.text ?? '',
      period: rawPeriod ? { start: rawPeriod.start, end: rawPeriod.end } : undefined,
      date: typeof rawDate === 'string' ? rawDate : undefined,
      body: body?.text ?? '',
      bullets: bullets?.list ?? [],
      tags: tags.map((f) => ({ label: f.label, values: f.list ?? [] })),
      level: level?.text ?? '',
      status: status?.text ?? '',
      rating: rating?.rating,
      url: url?.url,
      details: fields.filter((f) => !used.has(f)),
    };
  }

  // ------------------------------------------------------------ sections
  // Each section once, however many times a file's order names it (SA-20261223-25).
  const order = [...new Set(variant.sectionOrder ?? [])];
  const sections = [
    ...order.map((id) => doc.sections.find((s) => s.id === id)).filter((s): s is Section => s !== undefined),
    ...doc.sections.filter((s) => !order.includes(s.id)),
  ];

  const resolvedSections: ResolvedSection[] = [];
  for (const section of sections) {
    const ov = overrides[section.id];
    if (!(ov?.visible ?? section.visible)) continue;

    const items = orderedItems(section)
      .filter((item) => ov?.items?.[item.id] ?? item.visible)
      .filter((item) => {
        // An item the variant shows explicitly is kept even if it ended before the limit.
        if (ov?.hideEndedBefore === undefined || ov.items?.[item.id] === true) return true;
        const year = endYear(item, section.fields);
        return year === null || year === 'current' || year >= ov.hideEndedBefore;
      })
      .map((item) => resolveItem(section, item))
      .filter((item) => item.fields.length > 0);
    if (items.length === 0) continue;

    let titleSource: LocalizedText = section.title;
    const alias = section.role === undefined ? undefined : options.titleAliases?.[section.role];
    const preset = presetTitleForRole(section.role);
    if (ov?.title) titleSource = ov.title;
    else if (alias && preset && (section.title[locale] ?? '') === (preset[locale] ?? '')) titleSource = alias;

    resolvedSections.push({
      id: section.id,
      role: section.role ?? 'custom',
      type: section.type,
      title: tr.text(titleSource, `${section.id} › title`),
      footnote: tr.text(section.footnote, `${section.id} › footnote`),
      items,
    });
  }

  let ratingStyle: RatingStyle = variant.ratingStyle ?? options.themeRatingStyle ?? 'stars';
  let ratingIcon: ResolvedRatingIcon | undefined;
  if (ratingStyle === 'icon') {
    const id = variant.ratingIcon ?? options.themeRatingIcon;
    const icon = options.ratingIcons?.find((i) => i.id === id);
    if (icon) ratingIcon = resolveIcon(icon, locale);
    else ratingStyle = 'stars';
  }

  return {
    locale,
    pageSize: variant.pageSize,
    ratingStyle,
    ...(ratingIcon ? { ratingIcon } : {}),
    themeId: variant.themeId,
    profile,
    sections: resolvedSections,
    metadata: variantMetadata(doc, variant, locale, options.now),
    labels: { present },
    missingTranslations: tr.missing,
  };
}
