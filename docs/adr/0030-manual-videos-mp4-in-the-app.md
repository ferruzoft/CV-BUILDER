# ADR 0030 — The manual's videos: MP4, inside the app

- **Status:** accepted
- **Date:** 2026-12-22
- **Backlog:** item 24 (version 0.1.1, branch `v0.1.1-mp4-videos`); decision D28 (accepted by the user 2026-12-22)
- **Supersedes:** the video part of ADR 0027 (D20)
- **Changed by:** ADR 0032 — videos are placed by the chapters' Markdown; `videos.json` is gone
- **Changed by:** ADR 0033 — narrated videos with captions; budgets 1.5 MB per video, 12 MB in all

## Context

Version 0.1.0 published the manual's videos as WebM files attached to the GitHub release; the manual's _Watch the
video_ button opened that address in the browser. GitHub serves release files as downloads
(`application/octet-stream`), so the browser saved the file instead of playing it, the Windows 10 player does not
always open WebM, and the app needed the release's address at build time — an address that contains the owner's
user name, which the privacy check treats as private (it lived in a git-ignored `.env.local`). The owner asked for
videos that play without being downloaded.

## Spike (2026-12-22)

| Question                                                      | Result                                                                                                                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Size of the nine flows in H.264 (CRF 30, 1280×800, no audio)? | **3.4–3.5 MB in all** (0.28–0.53 MB each), against 25 MB in WebM. Text stays sharp (frames checked).                                                          |
| Does the app's Chromium (Electron 45.8.2) decode H.264?       | Yes: `canPlayType('video/mp4; codecs="avc1.640028"')` = `probably`.                                                                                           |
| Does a `<video>` play from `app://`?                          | Not at first: "Format error" until the scheme has the `stream` privilege.                                                                                     |
| Can it jump (seek)?                                           | Not with `net.fetch` on the file: it ignores the Range header and answers 200 with the whole file, so `seekable` was 0–0. Serving byte ranges (206) fixed it. |
| Does it work from the packaged app (files inside the asar)?   | Yes: the packaged E2E plays and seeks the video.                                                                                                              |

## Decision

- `npm run manual:videos` records each flow as before (WebM, Playwright's format), converts it with ffmpeg to MP4
  (H.264, yuv420p, `+faststart`, no audio) and writes `docs/manual/videos/<lang>-<video>.mp4`. ffmpeg is a developer
  tool (`FFMPEG` or the PATH); users need nothing.
- The MP4 files are **versioned** and bundled like the manual's pictures (a Vite glob in the manual window). At
  ≈ 0.4 MB a flow, git grows by about 3.5 MB each time all flows are re-recorded — only when a flow changes.
- The manual window shows a `<video controls>` under the chapters listed in `docs/manual/videos.json`, in the
  manual's language, captioned "Video: the steps of this chapter". Offline, no browser, nothing to configure.
- `app://` gets the `stream` privilege, and `.mp4` files are served with byte ranges (`Accept-Ranges`, 206 with
  `Content-Range`, 416), parsed by `src/main/byte-range.ts`; everything else is served as before. The CSP is
  unchanged: the videos come from the app itself (`'self'`).
- `baseUrl` in `videos.json`, `RENDERER_VITE_MANUAL_VIDEOS_URL` and the release upload of videos are gone.
- Tests: the manual unit test requires one MP4 per listed video and language, ≤ 1 MB each and ≤ 6 MB in all, and no
  orphans; the manual E2E plays a video, checks its language and source (`app://`), and seeks to the middle.

## Found in review

- The `manual-upkeep` skill still said "never commit videos" (D20): corrected to "versioned MP4, re-record only what
  changed".
- The byte-range answers had no direct test: the manual E2E now checks a part (206, `Content-Range`, length), the
  whole file (200 with `Accept-Ranges`) and a range outside the file (416).
- An empty `.mp4` would have answered 404 (a stream from 0 to −1 throws): it answers an empty 200.
- The video repeated its caption as its own label; it is labelled by the caption now (`aria-labelledby`).

## Alternatives considered

- **MP4 on the release, opened in the browser**: GitHub still serves it as a download; rejected.
- **GitHub Pages**: plays in the browser, but needs the site's address (the user name again) and a network; kept
  only as the fallback had the videos been too large.
- **WebM inside the app**: plays too, but 25 MB against 3.5 MB.
- **A remote `<video>` source**: would open the CSP to a remote origin, against ADR 0005.

## Consequences

- The installer grows by ≈ 3.5 MB (≈ 3 %). The manual is complete offline, videos included.
- Re-recording needs ffmpeg on the developer's computer; the build itself does not.
