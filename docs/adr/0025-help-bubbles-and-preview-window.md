# ADR 0025 — Help bubbles above every panel, and the preview in its own window

- **Status:** accepted
- **Date:** 2026-12-20
- **Backlog:** items 16 and 17 (work package 10); decisions D16 and D17

## Context

**#16.** The "?" help bubble (ADR 0023) was absolutely positioned under its button and grew to the right.
Inside a scrolling panel (Export's ATS review) it overflowed the panel, which clipped it and grew a sideways
scroll bar: the user scrolled to read it.

**#17.** The user wants the CV preview in a separate window (a second screen), with zoom and the magnifier,
following their changes — also for _Compare_, which shows two documents. Until now there was one window, and
the IPC gate only asked "is the sender the app's page?".

## Spike (2026-12-20, Electron 45 / Chromium 156)

| Question                                                                 | Result                                                                                         |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `popover` + CSS anchor positioning + `position-try-fallbacks` supported? | Yes (`CSS.supports` true for both).                                                            |
| "?" at the right edge of a 300 px scrolling panel                        | The bubble flipped to the left, ended 14 px inside the window; the panel gained no scroll bar. |
| "?" near the bottom of the window                                        | The bubble flipped above the button, entirely inside the window.                               |
| Panel scrolled by 20 px with the bubble open                             | The bubble moved by the same 20 px (it stays attached).                                        |

## Decision

**Help bubbles (D16).** The visible bubble is a `popover="manual"` element in the top layer, tied to its "?" by
a per-instance `anchor-name`, placed `bottom span-right` with fallbacks `flip-inline`, `flip-block` and both,
and hidden while its "?" is scrolled out of sight (`position-visibility: anchors-visible`). No panel can clip
it. Screen readers keep the previous behaviour through a visually hidden live region beside the button (empty
while closed, filled on open); the bubble itself is `aria-hidden` so the text is not read twice. Opening,
closing (Escape, click elsewhere) and focus are unchanged. The JavaScript fallback (measure and clamp) was not
needed.

An E2E opens all 13 tips at the smallest window (1024 × 640) and checks that each bubble lies inside the window
and that no panel scrolls sideways. It found three older layout bugs at that size — the editor's form, the
Themes editor and the Variants body shrank to 40–80 px because their side columns had fixed minimum widths —
fixed with columns that give way (`minmax`), tab rows that break onto a second line, and long section names
that break too.

**Preview window (D17).**

- **One window, reused**, opened from _Open in window_ in any preview's toolbar or View → _Preview in Window_
  (Ctrl+Shift+P); opening it again brings it to the front and switches what it shows. Its size and place are
  kept in `<userData>/preview-window.json` and used only while they fall on a connected screen. It closes with
  the main window. Two requests while it is being created share one window (found in review).
- **What it shows** is what the screen it was opened from shows, as a _source_ tagged with that screen: the
  active variant in the language being edited (editor, Themes), Export's language, the variant being edited
  (Variants), or both compared variants side by side (_Compare_). While the window shows a screen's source,
  that screen keeps it current (another compared variant, another language). The content is built by a pure
  function (`src/shared/preview-content.ts`, unit tested): deleted variants fall back to the active one,
  unknown languages to the document's default.
- **In sync without the disk**: while the window is open, the main window publishes the document as it is in
  memory, the variant and the theme editor's unsaved draft — only when one of them, the source or the interface
  language changed — and main forwards it; the window prints it through the existing `preview:render`. Main
  keeps the last content for a window that (re)loads, and forgets it when the window closes.
- **Security**: both windows get their webPreferences from one function (`secureWebPreferences`: sandbox,
  context isolation, no Node, web security) and the same navigation hardening and CSP. The preview window has
  its own preload exposing three functions (`renderPreview`, `currentContent`, `onContent`), and main now gates
  IPC **by window role**: every channel serves the main window only unless it says otherwise; `preview:render`
  serves both, `preview-window:current` the preview window only; a sender without a role is refused. Menu
  commands (undo, Home, tutorial) always go to the main window.
- The preview component was split into `PreviewView` (prints and draws one document: zoom, magnifier, pages)
  and `PreviewPane` (reads the stores and adds _Open in window_).
- **No zoom or magnifier in the window** (changed after delivery, at the user's request): its pages always fit
  its width, so a bigger window shows them bigger; zoom and the magnifier stay in the docked previews. The
  zoom there ran away: a single preview sat in an `auto` grid column, which grew with the drawn pages, so the
  next drawing was wider still. The column is now `minmax(0, 1fr)` as well, and an E2E checks that the pages
  fit and keep their width while the window is resized. The E2E delivered with the window only checked that
  one zoom click changed the zoom value, so it could not catch the loop.

## Alternatives considered

- **Measuring and clamping the bubble in JavaScript**: works everywhere, but needs scroll and resize listeners
  on every ancestor; the platform does it for us in this Chromium.
- **A portal to `document.body` with `position: fixed`**: escapes overflow but not transformed ancestors, and
  still needs measuring.
- **The preview window reading the saved project**: no relay, but unsaved edits and theme drafts would be
  missing — the reason to have a preview at all.
- **Sending the docked preview's PDF instead of the document**: one print for both windows, but the window could
  only show what a docked pane happens to be printing — nothing once the user moves to a screen without one.
- **Giving the preview window the full bridge**: simplest, but a page that only shows a PDF would reach files,
  exports and settings.
- **A window per variant or per screen**: more windows to manage for little gain; one window that switches is
  what the request describes.

## Consequences

- Each edit is printed twice while the window is open (main window and preview window); the print queue
  serializes them. Acceptable for a CV; revisit if previews feel slow.
- Two preload bundles must not share runtime imports: the bundler would split a shared chunk that a sandboxed
  preload cannot load (found by the E2E). The preview preload uses channel literals typed against the contract.
- New IPC channels must state which window may use them; the default (main only) is the safe one.
