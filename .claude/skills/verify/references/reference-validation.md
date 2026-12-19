# Validating against `reference/` (real personal data)

`reference/` holds the approved designs A/B/C as PDF and DOCX, generated from an earlier version of the real
seed (the git-ignored seed file in the project root). Both are personal data. Validation is legitimate local work; the rule is
that nothing derived from them ever lands in a versioned file.

## Procedure

1. Export with the real seed into the **session scratchpad** (never the repo):
   `node <skill>/scripts/export-cv.cjs "$(pwd)" <scratchpad>/real --seed <the seed file> --locale en --page Letter --themes <ids>`
   The references are **Letter** and **English**.
2. Open the reference and the export with the Read tool and compare structure first (sections, order,
   columns, what is bold/italic/colored), then measurements. At the rendering width the Read tool shows
   (≈950 px for 8.5 in) one inch ≈ 111.8 px and 1 pt ≈ 1.55 px — measure margins, line pitch and where page
   breaks fall, and adjust theme tokens (font size, line height, margins, entry spacing) rather than guessing.
3. Page count is a good acceptance signal: A, B and C fit in two Letter pages with the real seed.
4. Expected differences: some English texts (bullets of one earlier job, the volunteering line) were
   completed after the references were made, so they are a little longer; the references rule the **look**
   and the seed rules the **content**. Reference B hides one certification — that is a variant setting, never a theme rule.
5. **Delete** the scratchpad outputs that contain real data when you are done, and say so in your summary.
   Never paste real names, companies or contact data into commits, tests, docs, ADRs or skill files.
