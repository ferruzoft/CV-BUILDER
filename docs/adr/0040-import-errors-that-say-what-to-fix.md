# ADR 0040 — An import error says what to fix, and where

- **Status:** accepted
- **Date:** 2026-12-23
- **Backlog:** item 35 (version 0.1.2, branch `v0.1.2-import-errors`), decision D38

## Context

People write the JSON file by hand or ask an AI for it (the starter kit suggests it). When the app refused one, the
notice said "The file does not have the expected format" and one line in English, for example
`sections.3.items.0.values: Invalid input`. It said neither which line, nor how to write it. "The file is too large"
did not say how large, what the limit is or what takes the space.

## Decision

**A list of problems, each with its place.** Up to 10 at once, from the top of the file to the bottom, and the number
of those left out. Each one has:

- the line and the column, counted as text editors do;
- the way there with the file's own names: `experience → item 1 (Senior QA Engineer) → start`;
- what is wrong and how to write it, in the interface language;
- the line itself, or the part of it near the place.

_Copy details_ puts the list on the clipboard as text, to give it to whoever, or whatever, wrote the file.

**Main says which problem, the window says it in words.** `src/core/import` returns a code and what its message needs
(`problem-codes.ts`); the texts are in the three locales. A rule of ours in the schema carries its code in `params`
(`ruleProblem`), and Zod's own issues are translated in one place (`problems.ts`). A problem without a message of its own
falls back to a general one, with the technical detail.

**The place is found by reading the text again**, only when something failed. `JSON.parse` gives the position of an error
in some messages and not in others, and never that of a valid value. `json-source.ts` finds the first syntax error, the
offset of the value at a path and the part that weighs most, without recursion.

**A syntax error is told alone.** Whatever comes after it cannot be trusted. The usual slips have their own message: a
comma too many or missing, curly quotes, a comment, a quotation mark or a line break inside a text, a quotation mark
never closed, a file cut short, one not saved as UTF-8, and what an assistant writes around the JSON (a sentence, or
the three backticks of a code block).

**A file that is too large** says its size, the limit, and which part takes most of it, with its line. Files over 10 MB
are not read for that.

**Only what is in the file is named.** A seed or a JSON Resume is converted before the last checks, and there nothing is
called as in the file. The rules a person can break by hand are checked before converting (`seedV1Schema`). For what
is only known afterwards (more than 50,000 values), the message gives the file's own key for that part, or no place at
all, and never the names of the converted project. A problem in what the app itself added is not told.

The same reading serves an imported file, the project inside a zip, a backup and the app's own file at start.

## Alternatives

- **A JSON library that keeps positions** (`jsonc-parser` and others): a new dependency that ships, for some 200 lines
  that are easy to test against `JSON.parse`.
- **Zod's locales**: they translate "expected number, received string", which does not help someone who has never
  programmed, and do not cover the rules of the app.
- **Repairing the file** (removing the extra comma, turning `03/2024` into a date): the app would guess what someone's CV
  says. It could be offered later as a suggestion to accept.
- **An editor for the file inside the app**: the person already has the program they wrote it with.

## Consequences

- A new channel, `clipboard:write-text`: the main window only, write only, from 1 to 20,000 characters. The page cannot
  read the clipboard, and every clipboard permission stays denied.
- The words shown from the file are cut (60 characters a name, one excerpt per problem) and drawn as text. An error
  message sent in _Copy details_ holds pieces of the CV: it goes only to the clipboard, when the person asks.
- A new rule in the schema needs `params: ruleProblem(code, …)`, a code in `PROBLEM_CODES` and its text in the three
  locales. `import-problems.test.ts` fails when a code has no text.
- Explaining a refused file costs less than 0.1 seconds for one of 5 MB with a mistake, and about a second for files made
  to be slow (hundreds of thousands of wrong keys, millions of nested lists).
