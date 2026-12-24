# ADR 0039 — The app has no network

- **Status:** accepted
- **Date:** 2026-12-23
- **Backlog:** item 31 (version 0.1.2, branch `v0.1.2-audit`); findings SA-20261223-22 to -24

## Context

The app promises that nothing leaves the computer. Until now that rested on the session's request filter
(`onBeforeRequest`, ADR 0005) and the CSP. The second audit measured what the filter does not see, with listeners on
the same computer and Chromium's network log:

| Route                                                          | Before                                  |
| -------------------------------------------------------------- | --------------------------------------- |
| WebRTC, STUN over UDP                                          | packets reached the listener            |
| WebRTC, TURN over TCP (its user name can hold data)            | the connection reached the listener     |
| `dns-prefetch`, and a STUN server given by name                | the name was sent to the DNS server     |
| Spelling dictionary, for a language the system has none for    | Chromium asked its download server      |
| Automatic proxy detection (`wpad`), with the app doing nothing | the local network was asked for a proxy |
| `fetch`, `sendBeacon`, `WebTransport`                          | refused                                 |

The first three need code of someone else running in a page (a compromised dependency). The next two happened by
themselves.

## Decision

Chromium starts with no network (`disconnectFromNetwork` in `src/main/security.ts`, called before `ready`):

- `host-resolver-rules: MAP * ~NOTFOUND` — no host resolves, written as a name or as a number;
- `no-proxy-server` — no proxy is used or looked for;
- every web contents gets the WebRTC policy `disable_non_proxied_udp`: UDP to a number needs no lookup.

Measured again with all three: no packet or connection arrives, no name is asked for, and the idle app's network log
is empty. The request filter and the CSP stay: they are separate layers.

In development the switches are off, because the pages come from the dev server.

## Alternatives

- **Only the WebRTC policy**: TURN over TCP and the name lookups remain.
- **CSP `webrtc 'block'`**: Chromium in Electron 45 ignores it (measured).
- **A proxy that leads nowhere**: stops WebRTC but not `dns-prefetch`.
- **Turning the spelling check off**: people lose the underlining of mistakes, and the other routes stay.

## Consequences

- The spelling check uses the dictionaries of Windows and macOS. Where the system has none for the language, and on
  Linux, nothing is underlined: Chromium would have to download the dictionary.
- A feature that needs the network needs a new decision here first.
- Links still open in the browser: that is another program (`openManualLink`).
- `security:scan` flags the use of any of these routes, and any change to these settings, in someone else's change.
