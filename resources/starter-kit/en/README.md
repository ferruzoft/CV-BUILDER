# CV Builder — starting from a JSON file

This kit has three files:

- `cv-example.json` — a complete example CV (fictitious person and companies). Copy it and replace the data
  with yours.
- `README.md` — this guide: what each field means and how to import the file.
- `AI-PROMPT.md` — a ready-to-paste prompt to turn a CV you already have (PDF or Word) into this format with
  an AI assistant.

## Import the file

On the welcome screen choose **Import JSON file…** (with a CV already open: **Home → Start from another CV →
Import JSON file…**). The app checks the file before using it and tells you what is wrong if something is;
your current CV is backed up first. After importing, everything can be edited in the app.

## Texts in several languages

Texts that change with the language are written once per language:

```json
"headline": { "en": "Project Coordinator", "es": "Coordinadora de proyectos" }
```

`locales` lists the languages of your CV and `defaultLocale` is the main one (used when a translation is
missing). Names, e-mail, phone, links, dates, ratings, `id`s, `issuer` and `stack` are not per language.

## Field by field

| Field                 | What it is                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| `schemaVersion`       | Always `1` for this format.                                                                       |
| `person`              | `name`, `headline` (your title), `location`, `phone`, `email`, `links` (`label` and `url`).       |
| `summary`             | Your professional summary, a short paragraph.                                                     |
| `skills`              | `name`, `rating` from 0 to 5 in steps of 0.5 (4.5 = four and a half stars), `max` (5), `visible`. |
| `skillsExtra`         | One line with other skills, shown after the rated ones.                                           |
| `languages`           | `name`, `level` (e.g. "Advanced (C1)") and an optional `rating` from 0 to 5.                      |
| `experience`          | Your jobs: `company`, `role`, `location`, `start`, `end`, `bullets` (achievements), `stack`.      |
| `earlierExperience`   | Older jobs, shown in a shorter section. Same fields as `experience`.                              |
| `education`           | `institution`, `degree`, `location`, `start`, `end`.                                              |
| `certifications`      | `title`, optional `shortTitle`, `issuer`, a `date` — or `start`/`end` — and `status`.             |
| `achievements`        | Awards or activities: one `text` each.                                                            |
| `metadata` (optional) | What is written inside the exported files: `title`, `subject`, `author`, `keywords`, …            |

## Rules that avoid errors

- **Dates**: `"2024"` or `"2024-03"` (year and month). An `end` of `null` means "to date".
- **`status`** of a certification: `"completed"` or `"inProgress"`.
- **`id`**: a short name, unique in its list (`"job-1"`, `"english"`); letters, digits and dashes.
- Leave out what you do not have: an empty list `[]` is fine, and so is leaving a section out.
- JSON is strict: text in double quotes, commas between items, no comma after the last one, no comments. A
  text editor that marks JSON mistakes shows you the line (see _Without an AI_ below) — better than an online
  validator, which would receive your CV.

## Without an AI

**Easiest — no JSON at all.** In the app choose **Start with an empty CV** and type your CV in the editor,
section by section; the app takes care of the format.

**Or fill this example by hand:**

1. Install a free editor that marks JSON mistakes as you type, such as [Visual Studio Code](https://code.visualstudio.com) (Windows,
   macOS and Linux). Windows Notepad works too but marks nothing; avoid word processors and macOS TextEdit, which
   change quotes and the file format.
2. Make a copy of `cv-example.json` (keep the original to compare) and open the copy in the editor.
3. Go from top to bottom replacing the values after each `:` and in each list: texts between quotes, numbers
   (`"rating": 4.5`), `true`/`false` and `null` (a job that ended: replace `null` with a date in quotes,
   `"2024-03"`). Keep the field names, the quotes around texts, the commas, the brackets `[ ]` and the braces
   `{ }` as they are.
4. To remove an item, delete its whole block `{ … }` and one comma next to it — the one after it, or the one
   before it if it is the last item. To add one, copy a block together with its comma (`{ … },`), paste it just
   before another block and give it a new `id`.
5. One language only? Set `locales` and `defaultLocale` to that code (for example `["en"]` and `"en"`), fill that
   language in each text and delete the other language's line (the second one, for example `"es": "…"`) and the
   comma at the end of the line above it; otherwise the example's texts stay in your project.
6. Save it (the editor saves as UTF-8, which keeps accents) and import it with **Import JSON file…**.

The five usual mistakes:

- A missing comma between two fields or two items.
- A comma after the last item of a list or the last field of a block.
- Straight double quotes inside a text: write `\"` or use typographic quotes (“ ”).
- A date written another way: only `"2024"` or `"2024-03"`, never `"03/2024"`.
- A certification `status` other than `"completed"` or `"inProgress"`.

If the app says **The file is not valid JSON.** or **The file does not have the expected format.**, it lists what to
fix: the line and column, the place (`experience → item 1 → start` is the start date of your first job) and what
goes there. Fix it, save the file and import it again; your CV in the app stays as it was.

If the file is imported but the app did not use something in it (a misspelt field name, a block pasted twice), the app
lists that too. A note of your own is fine: give it a name that starts with `$` or `_`, such as `"_note"`.

## Using an AI assistant

Open `AI-PROMPT.md`, copy the prompt into your assistant, attach your current CV and this `cv-example.json`,
and save the answer as a `.json` file. Then import it and **check every date and fact**: assistants can make
mistakes. If the app refuses the file, **Copy details** copies what to fix, ready to paste back to the assistant.

**Privacy**: CV Builder sends nothing anywhere. Using an online assistant means sending your CV to that
service; remove anything you do not want to share (for example your phone or address) before attaching it.

## Other files the app imports

A project exported from CV Builder (JSON) and a [JSON Resume](https://jsonresume.org) file work too.
