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
- JSON is strict: text in double quotes, commas between items, no comma after the last one, no comments. If
  the app says the file is not valid JSON, paste it into any online JSON validator to find the line.

## Using an AI assistant

Open `AI-PROMPT.md`, copy the prompt into your assistant, attach your current CV and this `cv-example.json`,
and save the answer as a `.json` file. Then import it and **check every date and fact**: assistants can make
mistakes.

**Privacy**: CV Builder sends nothing anywhere. Using an online assistant means sending your CV to that
service; remove anything you do not want to share (for example your phone or address) before attaching it.

## Other files the app imports

A project exported from CV Builder (JSON) and a [JSON Resume](https://jsonresume.org) file work too.
