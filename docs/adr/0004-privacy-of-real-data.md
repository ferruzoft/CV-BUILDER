# ADR 0004 — Privacy of real CV data

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** 0

## Context

`cv-seed.json` and `reference/` contain the owner's real personal data (contact details, employment history).
The repository, its tests and snapshots must never contain them.

## Decision

1. `.gitignore` (in the **first** commit) excludes `cv-seed.json`, `*.seed.json`, `reference/`, `user-data/` and
   the original brief (which also contains personal details).
2. All tests, snapshots and examples use **`fixtures/cv-fixture.json`**: same structure as the seed, entirely
   fictitious data (people/companies invented, `example.com`/`example.org` URLs, `555-01xx` phone numbers).
   `tests/unit/fixture.test.ts` enforces both the edge-case coverage and the use of reserved domains.
3. ESLint `no-restricted-imports` forbids importing `cv-seed.json` or anything under `reference/` from source code.
4. The seed is only read **at runtime**: on first launch (copied into the user's data folder) or via manual import.
5. E2E tests run with `CV_BUILDER_USER_DATA` pointing to a temporary folder, never the real profile.
6. The app sends nothing over the network (no telemetry; remote requests are cancelled at the session level).
7. E2E tests set `CV_BUILDER_SEED_AUTODETECT=0`, so the app under test can never discover the real seed in the
   project root (added in Phase 1, see ADR 0007).
8. **`npm run check:privacy`** (first step of `npm run verify`): if a local `cv-seed.json` exists, it extracts
   identifying strings from it (name, contact, profile URLs, companies, institutions, issuers) and fails if any
   appears in a file git would version. The strings are never printed or stored. On machines without the seed
   the check is skipped. Added in Phase 1 after a real company name slipped into a code comment and a test title
   (caught before committing).

## Consequences

- Visual-regression snapshots are generated from the fixture, so they can be committed safely.
- Validating the themes against `reference/` (visual fidelity with the real seed) is a manual check on the
  owner's machine, not an automated committed test.
