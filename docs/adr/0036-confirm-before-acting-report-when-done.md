# ADR 0036 — Confirm before acting, report when done

- **Status:** accepted
- **Date:** 2026-12-23
- **Backlog:** item 32 (version 0.1.2, branch `v0.1.2-confirmations`); decision D36 (accepted by the user 2026-12-23)

## Context

The owner asked that exporting first ask whether to export and then say it worked, and that other actions such as
deleting do the same. Until now confirmations came in three different forms:

- the browser's `confirm()` for deleting an item, a language or a theme;
- an inline second button for a variant, a backup, a project zip and replacing the CV;
- an impact panel for structure changes.

Exports, fonts and icons asked nothing. Success was reported in a different place on each screen.

## Decision

**One dialog and one notice for the whole window** (`src/renderer/src/feedback/`).

- **The dialog** is a native modal `<dialog>` shown with `showModal()`, mounted once in `App.tsx` (on the welcome
  screen too):
  - The rest of the window is inert. Escape cancels. The browser returns the focus to the button that asked.
  - Cancel comes first and has the focus, so a hurried Enter never deletes anything. Actions that delete or replace
    use a solid red button.
  - The title asks the question with the object's name. The body says what will happen and what will not: it goes
    to the trash, a backup is kept, it can be undone.
  - `confirmAction()` returns a promise. A second request answers the first with "no", so there are never two
    dialogs at once.
  - Undo and redo, by keyboard or menu, are ignored while the dialog is open: the change it asks about was computed
    from the document as it was.
- **The notice** sits at the bottom right. Success goes into a polite live region, problems into an assertive one,
  so each notice is announced once.
  - A success notice closes after 10 s, but not while the pointer or the focus is on it. A problem stays until
    closed.
  - Its actions are real buttons. After one, the focus goes back where it was.
  - **Undo** (`notifyUndoable`) acts only while the document is still the one the change produced. After another
    edit it would undo that edit instead, so it does nothing. The change it reports is applied as its own undo step
    (`checkpoint`).

| Action                                         | Asks                                                          | Reports                                                       |
| ---------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------- |
| Export (single file)                           | the file, format, variant and language (JSON: every language) | saved and checked (or "with differences"), **Show in folder** |
| Batch export                                   | how many files; same-name files in the folder are replaced    | how many; files not written or not as meant make it a problem |
| Delete an item, section, field                 | with the section's or field's impact lines                    | done, **Undo**                                                |
| Remove a language, delete a variant            | yes                                                           | done, **Undo**                                                |
| Delete a theme, font, icon                     | yes (moved to the trash)                                      | done                                                          |
| Replace the CV, restore a backup, import a zip | yes (the current CV is backed up first)                       | as before: the page banner and the card's message             |

## Decisions inside the package

- **Type changes keep the impact panel.** Changing a section's or a field's type deletes nothing and keeps the
  original values. Its panel shows more detail than a dialog should hold, and it already asks in the page. Only the
  two deletions moved to the dialog. The panel's sentences are shared (`impactLines`).
- **"In use" is checked before asking.** A font or an icon that a saved theme uses cannot be deleted. Asking first
  and then refusing would be a pointless step, so the window checks its own theme list and says so at once. Main
  still checks when deleting.
- **Replacing the CV keeps its existing reports** (the banner above the page, the card's message). They already say
  what happened and where the backup is. Moving them would change texts users and tests rely on for no gain.
- **The browser's `confirm()` is gone from the renderer.** Its texts in the three languages are removed with it.

## Found in review

The independent review found these problems, all fixed:

- **The red button became unreadable on hover.** The generic button hover rule won; the button now keeps its color
  and darkens.
- **Removing a language used the document from before the dialog,** so an undo made while the dialog was open came
  back. It also merged into the previous undo step. It now reads the current document, as its own step, and undo
  waits while the dialog is open.
- **The notice closed under the pointer or the focus,** after which the focus fell to the page. It now stays while
  in use and gives the focus back.
- **Missing tests.** Added unit tests for the store and the Undo guard (`feedback.test.ts`) and E2E for deleting an
  icon, cancelling a restore and a zip import, and a notice that stays under the pointer.
- **Wrong texts:**
  - "1 files": the batch title has singular and plural forms.
  - An all-failed batch was green: problems are now a problem notice.
  - The JSON format said "in Spanish" although it holds every language.
  - "Ctrl+Z" was wrong on macOS; the shortcut is gone from the texts.
  - "recycle bin" became "trash" in English, as in macOS and Linux.
- **Nested live regions** would have announced an error twice.

## Alternatives considered

- **Keep `confirm()`.** It is the browser's, in the system's language rather than the app's, unstyled, with OK
  first, and it blocks the renderer.
- **Inline confirmations everywhere.** They are easy to miss, and every screen did them differently.
- **No confirmation for exports.** The save dialog already asks where. But the owner asked for a question first, and
  it is where the dialog says what exactly will be written.

## Consequences

- A call to main that fails and that no screen handles is a problem notice too, with a clean message
  (`failedCallMessage`, an `unhandledrejection` listener in `App.tsx`), and so is a theme that could not be deleted.
  The second security audit found both silent (SA-20261223-30).
- Each new destructive or file-writing action calls `confirmAction` and reports with `notifySuccess` or
  `notifyUndoable`. E2E answer with `confirmDialog(window)` / `cancelDialog(window)` from `tests/e2e/helpers/launch.ts`.
- The manual's export chapter and its videos (export PDF, batch, inspect a file) show the new step. The editor
  chapter says deletions ask and can be undone from the notice.
