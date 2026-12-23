---
name: ipc-channel
description: Add or change a capability the CV Builder renderer requests from the Electron main process (IPC channel, preload bridge, Zod contract, handler) without weakening the security baseline. Use this whenever the UI needs something only main can do — files, dialogs, printing, shell, themes on disk — or you edit src/shared/ipc-*, src/preload or a main handler.
when_to_use: New window.cvApi method; new main → renderer event; changing an IPC payload or response.
---

# Adding an IPC capability

The renderer is sandboxed and untrusted by design (ADR 0005). Every capability is one explicit, typed
function; main validates who is calling and what they send, and also what it sends back.

## Checklist (all seven, in this order)

1. **Channel name** in `src/shared/ipc-channels.ts` (`IpcChannel`), or `IpcEvent` for main → renderer
   pushes. This file stays dependency-free because the sandboxed preload imports it.
2. **Contract** in `src/shared/ipc-contract.ts`: Zod schema for `request` **and** `response`
   (`z.undefined()` for no payload; `z.strictObject` for requests so unknown keys are rejected).
3. **API type** in `src/shared/api.ts` (`CvApi`), returning `R<typeof IpcChannel.X>`.
4. **Preload** `src/preload/index.ts`: one function calling `ipcRenderer.invoke(channel, payload)`.
   Never expose `ipcRenderer` or a generic invoke.
5. **Handler** registered with the `handle(channel, fn)` from `createIpcRegistrar` (it checks the sender
   frame is the app and validates both schemas). Keep the handler thin; logic goes in pure modules.
6. **Renderer** uses `window.cvApi.<fn>` through a store or component.
7. **Tests**: update the exact `cvApi` key list in `tests/e2e/app-shell.spec.ts`; add an E2E for the
   happy path and one for a rejected payload when the input is user-controlled.

## Rules

- `handle(channel, fn)` serves the **main window only**; pass `['main', 'preview']` (or `['preview']`) as the
  third argument for the preview window (ADR 0025), and add the function to `PreviewApi` / `src/preload/preview.ts`
  only if that window needs it. A window without a role (`assignWindowRole`) is refused.
- The renderer never sends file system paths. Main picks files with native dialogs, from known folders
  (`app.getPath`, resources), or from an allow-list of paths it produced itself (see `ExportReveal`).
  When the renderer proposes a name, main reduces it to a bare file name.
- Write/delete only inside folders main owns, checked with `isInside()`/`resolveInside()`; prefer
  `shell.trashItem` over deletion for user content.
- No network: new remote hosts would also need an explicit exception in the session request filter —
  that is a product decision for an ADR, not a handler detail.
- Errors the user should see come back as a discriminated union (`status: 'error'`), not a thrown error; their text
  goes through `describeError()` (`src/main/error-text.ts`), which removes absolute paths.
- A channel that carries a CV uses `cvDocumentPayloadSchema` (5 MB at most), not `cvDocumentSchema`.
- Something that deletes, replaces or writes files asks first in the renderer (`confirmAction`, ADR 0036).
