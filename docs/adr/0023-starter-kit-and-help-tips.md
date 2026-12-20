# ADR 0023 — Import starter kit and help tips on technical terms

- **Status:** accepted
- **Date:** 2026-12-19
- **Backlog:** items 14 and 15 (work package 8); decisions D14, D15

## Context

The welcome screen said "import a JSON file" without saying which or how, and the app uses terms a job
seeker does not know (parser, ATS, JSON Resume, metadata…) with, at best, a one-line hint once a panel is open.

## Decision

- **Starter kit** (_Download an example (zip)_, under the import button on the welcome screen and on Home),
  in the interface language: `cv-example.json`, `README.md`, `AI-PROMPT.md`.
  - The example uses the **seed format** (D14): short, readable, multilingual, and what an AI fills in
    reliably. One trilingual master (`resources/starter-kit/cv-example.master.json`, fictitious) is reduced
    when the kit is built to the chosen language plus a second one, so the three versions cannot drift.
  - The guide explains every field, dates, ratings, languages, ids and common JSON mistakes, names the app's
    buttons exactly as the interface shows them, and states the privacy consequence of using an online AI;
    the prompt forbids inventing data and asks for JSON only.
  - Tests keep it honest: the example covers every key of the seed format, stays fictitious (reserved
    domains, 555 numbers), imports through the real migration in each language without losing entries, and
    each README names every field. E2E downloads the Spanish kit and imports its example.
- **Help tips** (D15): a "?" button (`HelpTip`) next to 13 terms — parser, ATS review, ATS text, JSON (CV
  Builder), JSON Resume, file name template, metadata, content language, target role, offer matching, fonts
  (≈ Arial), backups, project zip. A toggletip, not a hover tooltip: click, Enter or Space opens it, Escape or a
  click elsewhere closes it, the text appears in a live region that stays in the accessibility tree while empty, so it is announced, focus stays on the button, and its
  accessible name says which term it explains. It is never placed inside a `<label>`, another button (tabs) or a heading that names a region,
  so those keep their own names (found in review); for tab names the tip sits in the panel's first line. Texts are in
  es/pt/en, written for job seekers; a unit test requires every topic in every language. The USER_GUIDE has
  the same explanations as a glossary.

## Alternatives considered

- **JSON Resume as the example format**: widely known, but single-language and without the app's sections
  (ratings, earlier experience, certification status); the app still imports it.
- **Hover tooltips (`title` or custom)**: unreachable by keyboard, touch and many screen readers.
- **A help page instead of tips**: the explanation belongs where the term is.

## Consequences

- A change to the seed format must update the master example and the three READMEs (the tests fail first).
- New technical terms should get a help topic (add it to `src/shared/help-topics.ts` and the three locales).
