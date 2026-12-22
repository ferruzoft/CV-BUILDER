# ADR 0033 — A female voice and captions for the manual's videos

- **Status:** accepted
- **Date:** 2026-12-22
- **Backlog:** item 27 (version 0.1.1, branch `v0.1.1-voice-over`); decision D31 (accepted, limited by the owner to free
  voices: Piper or Windows)
- **Changes:** ADR 0030 (the videos had no sound)

## Context

The owner asked for a female voice in each language guiding the steps of the manual's videos, with a budget of zero:
Piper (open source) or the voices built into Windows. Later, the owner asked for captions in every language that the
viewer can turn on and off.

## Spike (2026-12-22)

| Question                                       | Result                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Which Piper voices are female?                 | Model cards state it only for en_US `ljspeech` and `kristin`. The others were measured: median pitch of the same sentence, calibrated on Windows voices (David, male: 91 Hz; Zira and Sabina, female: 180 and 210 Hz). es_MX `claude` ≈185 Hz (female); `ald` ≈148 Hz; pt_BR `cadu`, `jeff`, `edresson` 134–149 Hz; `faber` ≈161 Hz (ambiguous). |
| Licences (whole training chain, as Piper asks) | `ljspeech`: LJ Speech, public domain, trained from scratch. `claude`: Apache-2.0 in its card, training base not stated. `faber`: CC0 recordings, fine-tuned from `hifi_tts_92` (CC BY 4.0: attribution). Piper's own licensing page grants nothing over voices and says nothing about the audio they generate.                                   |
| Windows                                        | Desktop voices here: Zira (en-US), Sabina (es-MX), Helena (es-ES), David; no pt-BR without installing a language pack. More robotic than Piper.                                                                                                                                                                                                  |
| Choice                                         | The owner listened to samples of every candidate and chose `ljspeech` (en), `claude` (es) and `faber` (pt).                                                                                                                                                                                                                                      |
| Captions in the app                            | A small `.vtt` became a `data:` URL in the build, which the CSP refuses for a `<track>`; built as a separate file (`?no-inline`) it is served as `text/vtt` by the app's protocol and loads.                                                                                                                                                     |

## Decision

- Each video in `scripts/manual/shots.mjs` has `lines` — what the voice says, per step, in en/es/pt, naming buttons as
  the app does — and its script calls `say(key)` before acting. Piper speaks every line into a WAV before the recording
  starts (`scripts/manual/voices.mjs`; `PIPER_PYTHON`, `PIPER_VOICES`), so the recording never waits for synthesis.
- **Timing**: Playwright records in real time from the window's first frame, so the recording's start on the clock is
  its end minus its length. ffmpeg cuts the start-up away (the video now begins at its first step), lays each line at
  its moment (`adelay`, AAC mono 64 kb/s) and the same moments are written as WebVTT captions next to the video. Checked
  on a frame: a line plays while the pointer waits for it, and the action follows.
- **Captions**: the manual window adds the `.vtt` as a captions track and a _Captions_ button under each video, off by
  default (the voice already speaks) and remembered on this computer; Chromium's own menu offers them too.
- **Credits**: `voices.mjs` holds each voice's credit, and `npm run notices` writes them into `THIRD_PARTY_NOTICES.md`
  (Settings → About), including the CC BY 4.0 attribution `faber` inherits. Piper itself (GPL-3.0) is a developer tool
  that makes the audio; the app does not include or run it.
- Tests: the manual unit test requires a `.vtt` per video whose cues, in time order, say exactly the lines written for
  it (a changed line means recording again); the manual E2E loads the captions, turns them on and keeps the choice in
  another language.

## Found in review

- The remembered captions choice had no test: the manual E2E now reloads the window and finds captions still on.
- Turning captions on from the video's own menu left the _Captions_ button showing "off": the button now follows the
  tracks.
- Caption text was written to WebVTT without escaping `&` and `<`.
- The manual did not say the videos speak and can show captions (chapter 1, three languages); the CC BY 4.0 credit now
  names the Hi-Fi TTS dataset's authors too.

## Alternatives considered

- **Windows voices** (Sabina, Zira, and Maria for pt-BR after a language pack): free, but more robotic, and Microsoft
  publishes no clear terms for redistributing their audio.
- **Cloud neural voices** (Azure and the like): better quality, but not free in general; the owner ruled them out.
- **Speaking while the pointer moves**: shorter videos, but voice and action would compete; speaking first keeps each
  step clear.
- **Captions always on**: the narration already speaks; the owner asked for an on/off switch.

## Consequences

- Re-recording needs ffmpeg and Piper with the three voices on the developer's computer (`manual-upkeep`).
- The videos grew (sound and spoken pauses); budgets: 1.5 MB per video (the longest, exporting a PDF, is 1.3 MB), 12 MB in all (11 MB today).
- `claude`'s training base is not stated in its card: if it ever turns out to restrict the audio, the Spanish videos are
  re-recorded with another voice (Sabina) by changing one line in `voices.mjs`.
