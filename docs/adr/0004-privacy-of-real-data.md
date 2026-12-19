# ADR 0004 — Privacy of real CV data

- **Status:** accepted; points 4, 7 and 8 updated by ADR 0016
- **Date:** 2026-12-18
- **Phase:** 0

## Context

The private seed file and `reference/` contain the owner's real personal data (contact details, employment history).
The repository, its tests and snapshots must never contain them.

## Decision

1. `.gitignore` (in the **first** commit) excludes the seed file, `*.seed.json`, `reference/`, `user-data/` and
   the original brief (which also contains personal details).
2. All tests, snapshots and examples use **`fixtures/cv-fixture.json`**: same structure as the seed, entirely
   fictitious data (people/companies invented, `example.com`/`example.org` URLs, `555-01xx` phone numbers).
   `tests/unit/fixture.test.ts` enforces both the edge-case coverage and the use of reserved domains.
3. ESLint `no-restricted-imports` forbids importing the seed file or anything under `reference/` from source code.
4. The seed is only read **at runtime**, through an import (or `CV_BUILDER_E2E_IMPORT` in tests); since ADR 0016
   the app never looks for it on its own.
5. E2E tests run with `CV_BUILDER_USER_DATA` pointing to a temporary folder, never the real profile.
6. The app sends nothing over the network (no telemetry; remote requests are cancelled at the session level).
7. E2E tests could never discover the real seed in the project root (added in Phase 1, see ADR 0007). Since
   ADR 0016 the app looks for no file at all.
8. **`npm run check:privacy`** (first step of `npm run verify`): if the local seed exists, it extracts
   identifying strings from it (name, contact, profile URLs, companies, institutions, issuers) and fails if any
   appears in a file git would version. The strings are never printed or stored. On machines without the seed
   the check is skipped. Added in Phase 1 after a real company name slipped into a code comment and a test title
   (caught before committing). ADR 0016 moves its source to the app's own project and adds a self-test.

## Consequences

- Visual-regression snapshots are generated from the fixture, so they can be committed safely.
- Validating the themes against `reference/` (visual fidelity with the real seed) is a manual check on the
  owner's machine, not an automated committed test.
