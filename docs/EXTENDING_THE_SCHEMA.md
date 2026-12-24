# Extending the schema

The CV is generic data: **sections** (a type and a list of field definitions) whose **items** hold values
keyed by field id. Field definitions are data too, turned into Zod validators at runtime
(`src/core/model/field-values.ts`). Most extensions therefore need no code at all.

## Without code (from the app)

In the editor: _+ New section_ (title + type), then _Section structure_ to add, rename, reorder, duplicate,
hide or delete fields, choose their type, translation, requirement and role, and change the section's type.
Changes that touch data show their impact first and can be undone; type changes keep every value (what cannot
be converted stays in a hidden "(original)" field). See ADR 0014 and `src/core/model/structure.ts`.

| Section types | `text` (paragraph) · `list` (bullets) · `entries` (timeline) · `ratedList` (name + level) · `tags` · `keyValue` · `links`                            |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Field types   | `text` · `longText` · `date` (`yyyy`/`yyyy-mm`) · `dateRange` · `url` · `number` · `rating` (0–max, steps of 0.5) · `tags` · `list` · `select`       |
| Field roles   | Tell themes what a field means: `title subtitle organization location date period body bullets tags rating level url label status shortTitle detail` |

Roles matter for user-made sections: an `entries` section whose fields have the roles `title`, `period`,
`url` and `bullets` is laid out like the experience section in every theme and format.

## With code

Source of truth: `src/core/model/schema.ts` (Zod schemas, `CURRENT_SCHEMA_VERSION`). Everything below lives
in `src/core` and is unit-tested with the fictitious fixture (`fixtures/cv-fixture.json`).

A new rule in the schema (`refine`, `ctx.addIssue`) also says what to fix when someone imports a file that breaks it: give
it `params: ruleProblem('<code>', { … })`, add the code to `PROBLEM_CODES` (`import/problem-codes.ts`) and its text to
`importProblem.code` in the three locales (ADR 0040).

### A new field type

1. `FIELD_TYPES` (and `TRANSLATABLE_FIELD_TYPES` if it can differ per language) in `schema.ts`.
2. The value's shape: `fieldValueSchema`, `initialValue` and `hasValue` in `model/field-values.ts`.
3. Display text: `resolveField` in `resolver/resolve.ts` (what renderers receive in `ResolvedField`).
4. Renderers if it needs special handling: `render/html.ts`, `export/docx.ts`, `export/text-formats.ts`,
   `export/json-resume.ts` (structured mapping).
5. Conversions from and to the other types: `decode`/`encode` in `model/structure.ts` (and a test that a
   conversion that loses information keeps the original), plus the role it suggests (`suggestedRole`).
6. The editor input: `renderer/src/editor/fields/FieldEditor.tsx` (and `inputs.tsx`).
7. UI strings `structure.type.<type>` in `renderer/src/i18n/locales/{es,pt,en}.json` (all three: a test
   checks they match).

### A new section type

`SECTION_TYPES` in `schema.ts`, its default fields in `defaultFieldsForType` (`model/presets.ts`), the fields
it requires in `requiredFieldsFor` and what it prints in `fieldsShownByType` (`model/structure.ts`), its
default display mode in `defaultDisplay` (`themes/manifest.ts`), and the strings `editor.sectionType.<type>`
and `structure.typeHelp.<type>`.

### A new role or a new well-known section

Roles: `FIELD_ROLES` in `schema.ts` and `ResolvedItem` accessors in `resolver/types.ts` if renderers need
them. Well-known sections (placement and display per theme): `KNOWN_SECTION_ROLES` and a preset in
`model/presets.ts`.

### Changing the stored format: migrations

Every saved or imported JSON passes through `migrateToCurrent` (`src/core/migrations/index.ts`):

1. Bump `CURRENT_SCHEMA_VERSION` in `schema.ts`.
2. Add a step `N: (input) => …` to `STEPS`, in its own file (see `v2-variants.ts`), turning a version-N
   document into N+1. The final document is validated with the full schema.
3. Test it in `tests/unit/core/migrations.test.ts` (old document in, current document out, nothing lost).

On load, the app migrates the project and keeps the original in `backups/cv-schema-v<N>-….json`. Files from a
newer version are refused with a clear message instead of being damaged.

### Translation by AI (extension point)

`src/core/i18n/translation-provider.ts` defines the interface a translation service would implement (with the
user's own API key); the MVP ships none, and any network access would need an explicit exception in the
session's request filter (ADR 0005).
