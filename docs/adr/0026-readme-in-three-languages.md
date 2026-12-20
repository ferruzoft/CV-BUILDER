# ADR 0026 — The README in three languages

- **Status:** accepted
- **Date:** 2026-12-20
- **Backlog:** item 12 (work package 11); decisions D10 and D21

## Context

Whoever opens the project should read its front page in their language. The app speaks Spanish, Portuguese
and English, but every document was English only. The user guide becomes the illustrated in-app manual
(item 18, D21), so this package translates the README only. The owner also asked the README to say plainly
what has not been tested.

## Decision

- **Three files**: `README.md` (English, the one GitHub shows), `README.es-MX.md` and `README.pt-BR.md`, each
  opening with a language line (_English · Español (México) · Português (Brasil)_) that marks its own language and
  links the other two. Everything else (user guide until item 18, ADRs, skills, CLAUDE.md) stays in English;
  the translations say so where they link those documents.
- **A section of limitations and warnings**, in all three: tested on Windows 10 x64 only (Windows 11 and the
  arm64 installer never run; the packaged app at the end of each work package, the installer once), macOS never
  built or tested (its unsigned-app instructions follow Apple's current steps but are unverified), Linux only
  built in WSL2; unsigned installers and no automatic updates; Word output checked in Word 365 only;
  the ATS review is guidance; no test with a real screen reader; backups stay on the same computer; an online AI
  assistant receives what the user gives it; licences of added fonts and icons; ready-made texts only in
  es/pt/en.
- **Wording**: Mexican Spanish ("computadora", "agregar", "ícono", "presiona") and Brazilian Portuguese
  ("aplicativo", "arquivo", "você"); buttons and menus with the **exact label the app shows** in that language.
  Reviewing the app for D10 found Spain-Spanish forms mixed in ("Añadir…", "icono", "pulsa"): the Spanish
  interface now uses the Mexican forms throughout, so the README and the app agree.
- **Drift guard** (`tests/unit/readme-languages.test.ts`, part of `npm run verify`): same heading structure,
  same number of list items under each heading, same inline code (commands, paths, file names), same linked
  documents, in-page links that reach a heading of their own file, identical code blocks, tables of the same
  size, the language line, the app's labels read from the locale files and the menu table, and the macOS
  warning. Mutations — a heading moved a level, a label changed, a warning added in one language only, a typo in
  a command — each make it fail.
- **Rule**: CLAUDE.md's "docs in English" gets this exception; a user-facing change updates the three files
  (`phase-workflow` docs step, `review` checklist).

## Alternatives considered

- **One README with three sections**: one file to keep in step, but readers scroll past two languages and
  GitHub's table of contents triples.
- **Translating the user guide now as well**: it is about to become the illustrated manual (item 18); it would
  be translated twice.
- **Comparing the texts by machine translation**: not offline, not deterministic; the structural checks catch
  the usual failure (a section added in one language only).

## Found in review

The first draft claimed every change was checked "end to end on Windows 10/11 … the installed app" (it is not:
Windows 10 x64, the packaged app per work package, the installer once), put the user's themes, fonts and icons
inside the data folder (they sit next to it), and its drift test let a bullet added in one language only pass.
All three were corrected; the test gained the list and inline-code checks above.

## Consequences

- Every user-facing change costs two more paragraphs; the test points at what was forgotten.
- Code comments inside fenced blocks stay in English so the commands are byte-identical across languages.
