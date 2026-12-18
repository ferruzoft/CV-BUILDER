# ADR 0006 — Generic section/field model (schemaVersion 2)

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** 1

## Context

Priority #1 of the brief is flexibility: new categories and fields without touching code. The seed
(`cv-seed.json`) has fixed top-level keys (`skills`, `experience`, `education`…), which would force code changes
for every new kind of content.

## Decision

1. **The CV is a list of sections.** Each section has an id, a multilingual title, a **type**
   (`text`, `list`, `entries`, `ratedList`, `tags`, `keyValue`, `links`), an optional semantic **role**
   (`summary`, `skills`, `experience`… or any custom slug), visibility, sort mode, an optional footnote,
   its **field definitions** and its **items**.
2. **Uniform items.** Every item, whatever the section type, is `{ id, visible, values: { fieldId → value } }`.
   The section type only changes how it is rendered and which fields it needs (a `ratedList` needs a `rating`
   field, `links` a `url` field). This makes changing a section's type (Phase 6) lossless: values stay keyed by
   field id; unknown keys are tolerated and kept.
3. **Field definitions are data**: id, multilingual label, type (`text`, `longText`, `date`, `dateRange`, `url`,
   `number`, `rating`, `tags`, `list`, `select`), `translatable`, `required`, `visible`, optional `role`
   (semantic hint for themes: `title`, `organization`, `period`, `bullets`…), `defaultValue`, `options`, `max`.
   `fieldValueSchema()` converts a definition into a **Zod validator at runtime**.
4. **Value shapes**: translatable text = `{ en, es, pt… }`; translatable list = array of such maps (one per
   bullet); translatable tags = `{ locale: string[] }`. Dates `yyyy` / `yyyy-mm`; ranges `{ start, end }` with
   `end: null` = current; an empty range is **not stored** (so `{ start: null, end: null }` unambiguously means
   "current, start unknown").
5. **Two validation levels**: structure (must pass to load/save; files are never left invalid) and content
   (types/ranges per field + `required`), reported in the editor without blocking autosave.
6. **Migrations**: the seed format is **schemaVersion 1**; `migrateV1ToV2` converts it to the generic model
   without inventing content. Every load and import goes through `migrateToCurrent`. Files from a newer
   app version are refused and left untouched.
7. **Default titles and labels** (e.g. "Professional Experience / Experiencia profesional / Experiência
   profissional") are UI defaults in `presets.ts`, editable and translatable. They follow reference design A;
   theme-specific headings (B "Skills", C "Core Competencies") will be per-variant title overrides (Phase 5).
8. **Profile and document metadata** stay fixed structures (themes need a predictable header; metadata maps to
   PDF/DOCX properties). Extra personal data can go in custom sections (`keyValue`, `links`).
9. **Content locales** are configurable (`locales.available`, `locales.default`). Removing a locale keeps its
   texts in the data (no data loss); re-adding it restores them. Translation status is computed for every
   translatable value (`translationGaps`).
10. **AI-assisted translation** is an extension point only (`TranslationProvider` interface, main-process side,
    opt-in, user's own key, suggestions reviewed by the user). Not implemented in the MVP.

## Alternatives considered

- **Keep the seed's fixed structure** and add a generic "custom sections" area: two code paths for every
  renderer, and standard sections could never be restyled or retyped by the user.
- **JSON Schema (Ajv) instead of Zod** for user-defined fields: another validation stack next to Zod, which is
  already required for IPC.

## Consequences

- Renderers (Phase 2+) must lay out sections from types and roles, with a generic fallback for custom roles.
- `ratingLevels` (text rating style thresholds/labels) live in the document so they are editable and
  translatable; defaults reproduce theme C (≥ 4.75 Expert, ≥ 3.75 Advanced, otherwise Working knowledge).
