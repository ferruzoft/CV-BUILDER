/**
 * Job offer matching, 100 % local: the offer text never leaves the machine.
 *
 *   offer text ──extractOfferTerms──▶ terms ──▶ for each term: present in the variant · in the data but
 *   hidden in this variant (suggest showing those items) · missing
 *
 * It never rewrites content: suggestions are limited to showing items the user already wrote, and
 * picking the variant that covers the offer best.
 */
import { normalizeForMatch } from '../ats/rules';
import type { CvDocument, Section, SectionItem, Variant } from '../model/schema';
import { resolveCv } from '../resolver/resolve';
import type { ResolvedCv } from '../resolver/types';
import { clipText } from '../util/text';

/** Function words and generic job-ad vocabulary in en/es/pt (normalized: lowercase, no accents). */
const STOPWORDS = new Set(
  `a an and are as at be been but by can could do does for from had has have he her his how i if in into is it
its may more most must no not of on or our out over own same she should so some such than that the their them then
there these they this those through to too under up very was we were what when where which while who whom why will
with would you your yours about above after again against all also am any because before being below between both
during each few further here just like many much new nor off once only other ours per plus since still within
without etc via
el la los las un una unos unas y o u de del al a ante con contra desde durante en entre hacia hasta para por segun
sin sobre tras que como cuando donde quien cual cuales este esta estos estas ese esa esos esas aquel su sus nuestro
nuestra nuestros nuestras tu tus mi mis se le les lo es son ser fue sera estar esta estan hay muy mas menos tambien
ya no si sí todo toda todos todas otro otra otros otras cada mismo misma
o os as um uma uns umas e ou do da dos das ao aos no na nos nas pelo pela pelos pelas com sem sob ate entre seu sua
seus suas nosso nossa voce voces ele ela eles elas isso isto aquilo sao ser foi estar esta estao tem ter muito mais
tambem ja nao sim todo toda todos todas outro outra outros outras cada mesmo
experience experiences experienced years year team teams work working company role position job candidate
candidates looking seeking ability strong excellent good knowledge skills skill required requirements preferred
plus nice responsibilities responsible including include includes based level senior junior mid opportunity
benefits salary apply join help ensure across within using use day days environment ideal minimum least
experiencia experiencias anos ano equipo equipos trabajo trabajar empresa puesto cargo candidato candidatos buscamos
buscando capacidad conocimiento conocimientos requisitos requisito deseable deseables valorable responsabilidades
incluyendo nivel oportunidad beneficios salario postular unete ayudar asegurar usando manejo dominio minimo
experiencias anos equipe trabalho trabalhar empresa vaga cargo candidato procuramos buscamos capacidade
conhecimento conhecimentos requisitos desejavel diferencial responsabilidades incluindo nivel oportunidade
beneficios salario ajudar garantir usando dominio`.split(/\s+/),
);

/** Tokens: words plus technical spellings (C#, C++, CI/CD, Node.js, .NET, ISO-27001), never ending in `.`, `/` or `-`. */
const TOKEN = /[\p{L}\p{N}][\p{L}\p{N}+#./-]*[\p{L}\p{N}+#]|[\p{L}\p{N}]/gu;

function tokens(segment: string): string[] {
  return normalizeForMatch(segment).match(TOKEN) ?? [];
}

function technical(token: string): boolean {
  return /[\d+#./]/.test(token);
}

/** No word or title is longer. A picture pasted as text is one word, too long to look for (SA-20261224-39). */
const MAX_TERM = 100;

const fits = (term: string) => term.length >= 2 && term.length <= MAX_TERM && !STOPWORDS.has(term);

function useful(token: string): boolean {
  return fits(token) && !/^\d+$/.test(token);
}

export interface OfferTerm {
  /** Normalized form used for matching. */
  term: string;
  /** As written in the offer (first occurrence). */
  display: string;
  weight: number;
}

/** Shown as typed in the offer, so "CI/CD" stays "CI/CD". */
function displayOf(original: string, term: string): string {
  const flat = original.normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const pattern = term
    .split(' ')
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[^\\p{L}\\p{N}]+');
  const m = new RegExp(pattern, 'iu').exec(flat);
  if (!m) return term;
  // Map back to the original string (same length after removing diacritics only for NFC input).
  return original.slice(m.index, m.index + m[0].length).length === m[0].length
    ? original.slice(m.index, m.index + m[0].length)
    : m[0];
}

/**
 * The offer's key terms, best first: known CV vocabulary that the offer mentions, then frequent or
 * technical words and two-word phrases.
 */
export function extractOfferTerms(offer: string, vocabulary: readonly string[] = [], max = 30): OfferTerm[] {
  const normalizedOffer = ` ${tokens(offer).join(' ')} `;
  const scores = new Map<string, { weight: number; first: number }>();
  const add = (term: string, weight: number, first: number) => {
    const current = scores.get(term);
    if (current) current.weight += weight;
    else scores.set(term, { weight, first });
  };

  // 1. Known vocabulary from the CV (skills, tags, titles) that appears in the offer.
  for (const raw of vocabulary) {
    const term = tokens(raw).join(' ');
    if (!fits(term)) continue;
    const at = normalizedOffer.indexOf(` ${term} `);
    if (at >= 0) add(term, 5, at);
  }

  // 2. Words and two-word phrases from the offer itself.
  let position = 0;
  for (const segment of offer.split(/[\n\r.;:!?()•·|,]+/)) {
    const words = tokens(segment);
    words.forEach((w, i) => {
      position++;
      if (!useful(w)) return;
      add(w, technical(w) ? 1.5 : 1, position);
      const next = words[i + 1];
      if (next !== undefined && useful(next)) add(`${w} ${next}`, 0.75, position);
    });
  }

  const ranked = [...scores.entries()]
    // Phrases need to repeat (or be known vocabulary) to beat their own words.
    .filter(([term, s]) => !term.includes(' ') || s.weight >= 1.5)
    .sort((a, b) => b[1].weight - a[1].weight || a[1].first - b[1].first);

  const out: OfferTerm[] = [];
  for (const [term, s] of ranked) {
    if (out.length >= max) break;
    // Skip a single word already covered by a chosen phrase with the same weight or more.
    if (
      !term.includes(' ') &&
      out.some((o) => o.term.includes(' ') && o.term.split(' ').includes(term) && o.weight >= s.weight)
    ) {
      continue;
    }
    out.push({ term, display: displayOf(offer, term), weight: Math.round(s.weight * 100) / 100 });
  }
  return out;
}

// ------------------------------------------------------------------ CV side

function stringsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsOf);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(stringsOf);
  return [];
}

/** All text of an item in every language (what the user wrote, visible or not). */
function itemText(item: SectionItem): string {
  return ` ${tokens(stringsOf(item.values).join(' . ')).join(' ')} `;
}

function resolvedText(cv: ResolvedCv): string {
  const parts: string[] = [cv.profile.headline, ...cv.profile.links.map((l) => l.display)];
  for (const s of cv.sections) {
    parts.push(s.title, s.footnote);
    for (const i of s.items) {
      parts.push(...i.fields.map((f) => f.text), ...i.bullets, ...i.tags.flatMap((t) => t.values));
    }
  }
  return ` ${tokens(parts.join(' . ')).join(' ')} `;
}

/** Skill names, tags, roles and titles: the vocabulary an offer is most likely to share. */
export function cvVocabulary(doc: CvDocument): string[] {
  const out = new Set<string>();
  for (const section of doc.sections) {
    for (const item of section.items) {
      for (const field of section.fields) {
        const v = item.values[field.id];
        const short =
          field.type === 'tags' ||
          field.type === 'list' ||
          field.role === 'title' ||
          section.type === 'ratedList';
        if (short) for (const s of stringsOf(v)) if (s.length <= 40) out.add(s);
      }
    }
  }
  return [...out];
}

function itemLabel(section: Section, item: SectionItem, locale: string): string {
  for (const field of section.fields) {
    const v = item.values[field.id];
    if (typeof v === 'string' && v.trim() !== '') return v.trim();
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      const record = v as Record<string, unknown>;
      const text: unknown = record[locale] ?? Object.values(record)[0];
      if (typeof text === 'string' && text.trim() !== '') return text.trim();
    }
  }
  return item.id;
}

/** Hidden items named for each term: once one of them is shown, the term is present. */
const MAX_ITEMS_PER_TERM = 20;
const MAX_ITEM_LABEL = 200;

export type TermStatus = 'present' | 'hidden' | 'missing';

export interface TermMatch extends OfferTerm {
  status: TermStatus;
  /** For `hidden`: the first items that contain the term but are not shown in this variant. */
  items: { sectionId: string; itemId: string; label: string }[];
}

export interface OfferMatch {
  terms: TermMatch[];
  /** Share of the offer's terms present in the variant, 0–1. */
  coverage: number;
}

const isIn = (text: string, { term }: OfferTerm) => text.includes(` ${term} `);

/** Share of the terms found in the text of a variant. */
function coverageOf(terms: readonly OfferTerm[], shown: string): number {
  return terms.length === 0 ? 0 : terms.filter((t) => isIn(shown, t)).length / terms.length;
}

export function matchOffer(doc: CvDocument, variant: Variant, offer: string, max = 30): OfferMatch {
  const terms = extractOfferTerms(offer, cvVocabulary(doc), max);
  const cv = resolveCv(doc, variant);
  const shown = resolvedText(cv);
  const visible = new Set(cv.sections.flatMap((s) => s.items.map((i) => `${s.id}/${i.id}`)));
  // The text of each hidden item, read once and not once per term (SA-20261223-25).
  const hidden = doc.sections.flatMap((section) =>
    section.items
      .filter((i) => !visible.has(`${section.id}/${i.id}`))
      .map((item) => ({ section, item, text: itemText(item) })),
  );
  const matches: TermMatch[] = terms.map((t) => {
    if (isIn(shown, t)) return { ...t, status: 'present', items: [] };
    const items: TermMatch['items'] = [];
    for (const { section, item, text } of hidden) {
      if (items.length === MAX_ITEMS_PER_TERM) break;
      if (!isIn(text, t)) continue;
      const label = clipText(itemLabel(section, item, variant.locale), MAX_ITEM_LABEL);
      items.push({ sectionId: section.id, itemId: item.id, label });
    }
    return { ...t, status: items.length > 0 ? 'hidden' : 'missing', items };
  });
  return { terms: matches, coverage: coverageOf(terms, shown) };
}

export interface VariantCoverage {
  variantId: string;
  name: string;
  coverage: number;
}

/**
 * How much of the offer each variant covers, one variant at a time: each one resolves the whole CV, so with many of
 * them the window goes on working in between.
 */
export function* variantCoverages(doc: CvDocument, offer: string): Generator<VariantCoverage, void> {
  const terms = extractOfferTerms(offer, cvVocabulary(doc));
  for (const v of doc.variants) {
    yield { variantId: v.id, name: v.name, coverage: coverageOf(terms, resolvedText(resolveCv(doc, v))) };
  }
}

/** Variants ranked by how much of the offer they cover (best first). */
export function rankVariants(list: readonly VariantCoverage[]): VariantCoverage[] {
  return [...list].sort((a, b) => b.coverage - a.coverage);
}

/** The variant with the given items made visible (the only change matching ever proposes). */
export function showItems(variant: Variant, items: { sectionId: string; itemId: string }[]): Variant {
  const sections = { ...variant.sections };
  for (const { sectionId, itemId } of items) {
    const current = sections[sectionId] ?? {};
    sections[sectionId] = { ...current, visible: true, items: { ...current.items, [itemId]: true } };
  }
  return { ...variant, sections };
}
