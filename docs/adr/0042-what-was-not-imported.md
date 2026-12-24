# ADR 0042 — After importing, the app says what it left out

- **Status:** accepted
- **Date:** 2026-12-24
- **Backlog:** item 36 (version 0.1.3, branch `v0.1.3-unused-keys`); decision D40

## Context

The seed format and JSON Resume take keys they do not know. With `experiencia` instead of `experience`, the file was
accepted, the CV had no experience, and nothing said so. Looking at everything that can be lost that way, there was more:

- keys a JSON Resume has and the app has no place for (a skill's `keywords`, a certificate's `url`), and values it could not
  read (`"startDate": "March 2020"`, a level that is not one of the usual words) or read only in part (`2021/06/15`, of which
  the CV got the year);
- a key written twice, after pasting a block: JSON keeps the last one, and the first is gone.

The app's own format was already safe from the first: there, an unknown key refuses the file (ADR 0040).

## Decision

**The file is still accepted, and the notice lists what was left out**: up to 10 items in the order of the file, and the
number of the rest. Each one has the line and column, the way there with the file's own names, why it was left out, and the
line itself: the same list, and the same _Copy details_, as for a refused file. The notice itself says that there is a list,
because it is what a screen reader announces. It stays until the notice is closed. A project zip and a restored backup say
it too.

**A similar name, when there is one.** One slip for every four letters, without counting capitals, accents or dashes
(`skils`, `experiencia`, `skills_extra`), or another name for the same thing: what the other format calls it, and how it is
said in Spanish and Portuguese (`work`, `habilidades`, `idiomas`). Only names that the format has in that place and the file
does not use yet.

**The same key in many entries is told once** for each reason, at the first, with the number of places. A value that could not
be read is told once for each value, because each one has to be corrected.

**What is not worth telling is not told**: an empty value; `visible: true`, which is how an entry is without it; what a JSON
Resume says about itself (`meta`); an end date in words ("Present", "a la fecha"), which is what the CV gets; and the notes
people keep in the file. A name that starts with `$`, `_` or `//` is a note. Of a key written twice, a copy that is empty or
says the same as the last one loses nothing, and what was inside a lost copy is told with it.

**The schemas say which keys exist**, so there is no second list to keep (`left-out.ts` walks them). What a format knows and
the app does not use is a rule beside the code that converts it. A test imports a seed and a JSON Resume with every key, and
fails when something is neither in the CV nor told, or when the schema has a key that the test does not.

## Alternatives

- **Refusing the file**, as the app's own format does: people keep notes in it, and a JSON Resume has parts the app does not
  have. It would stop someone who only wants to go on.
- **Importing it under the similar name**: the app would guess what someone's CV says (ADR 0040 rejects the same).
- **Asking before importing**: one more step for everyone. The previous project is kept as a backup anyway.

## Consequences

- A value of an item (`values`) in the app's own format can still have a key that no field of its section has. It is kept,
  because it may belong to a field that was deleted and can be restored, so it is not told either.
- A day in a date (`2014-06-01`) is not told: the CV keeps months.
- Whether a profile's user name is lost is known by looking for it in the link, both from the file: only its first 200
  characters count, or a file made for it freezes the app for minutes (SA-20261224-34).
- A file with hundreds of thousands of unknown keys takes about two seconds to import, five on a busy computer. Accepted
  (SA-20261224-38): it grows only with the size, happens once, and no real file is like that.
- `fromJsonResume` no longer returns the three sections it skipped, which nothing showed.
