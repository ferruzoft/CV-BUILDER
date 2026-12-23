# Step 2 — Implement

Work in layers, each one testable before the next depends on it:

1. **`src/core`** — pure TypeScript: no Electron, React or `node:*` imports (ESLint enforces it). Put every
   piece of logic here that can live here; it is where unit tests are cheap and coverage is enforced.
   Document operations are pure and immutable and return the same object when nothing changed (autosave
   relies on that).
2. **`src/main`** — keep Node-only modules free of Electron (storage, theme registry, theme store) so they
   are unit-testable with temp folders; Electron glue (windows, dialogs, shell, protocol) stays thin.
   New main ↔ renderer capability → the `ipc-channel` skill.
3. **`src/renderer`** — Zustand stores, pure core operations, controlled inputs. A local draft that must
   follow a prop uses "adjust state when a prop changes" (compare with a stored previous value during
   render), not `setState` inside `useEffect` (the react-hooks lint rule rejects it).
4. **i18n** — every UI string in `es`, `pt` and `en` with identical keys (a test checks); prefer neutral
   wording like "Páginas: {{count}}"; where a sentence needs it, `_one` and `_other` in the three languages.
5. **Tests next to the code** — see the `write-tests` skill. Stable `data-testid`s for anything E2E touches.

Editing tips that avoid silent failures:

- Prefer the Edit tool. Prettier rewraps lines, so string-replace scripts written from memory miss their
  target; if you script edits, make every replacement fail loudly when not found and re-read the file first.
- Run `npx prettier --write <paths>` and `npx eslint . --max-warnings=0` after a batch of edits; fix lint
  at the root (types, structure) rather than with disables. Justified disables carry a reason comment.
- Accessibility is part of done: labels, focus order, `aria-*` on custom widgets, AA contrast in both
  color schemes.

Security invariants (ADR 0005, 0035): the renderer never chooses file paths; every IPC payload and response is
validated with Zod; no remote content; links only `https:`/`mailto:`.

UI traps already hit: a panel hidden with `hidden` (inactive tab) measures 0 px wide — size canvases from a
`ResizeObserver` and draw when the width is known, never from `clientWidth` at fetch time. Grid columns that
hold form controls use `minmax(0, 1fr)`, or a long `<select>` option pushes them out of their card.
