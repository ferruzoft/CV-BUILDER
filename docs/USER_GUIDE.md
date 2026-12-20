# CV Builder — user guide

CV Builder keeps your CV as data — every text in each of your languages — and turns it into finished files
(PDF, Word, HTML, Markdown, ATS text, JSON) in the design and language you choose. Everything stays on your
computer: no account, no server, no telemetry.

The interface is in Spanish, Portuguese or English, and its appearance is _System_ (follows your computer's
light or dark setting), _Light_ or _Dark_. Choose both on the welcome screen or in Settings → _Interface_; they
apply at once and are remembered. The appearance changes only the app: your CV keeps the colors of its theme.

## 1. First start

- The first time, the app asks for the interface language and appearance (step 1 of 2) and then how to
  begin (step 2).
- The welcome screen offers two ways to begin: _Import JSON file…_ (a CV Builder seed or project file, or a
  **JSON Resume** file) or _Start with an empty CV_.
- **Not sure which file?** _Download an example (zip)_, under the import button (also on Home), saves a kit in
  the interface language: `cv-example.json` (a complete fictitious CV in the format the app imports),
  `README.md` (what each field means, dates, ratings, languages, common JSON mistakes) and `AI-PROMPT.md` (a
  prompt to paste into an AI assistant together with your current CV in PDF or Word, so it rewrites it in that
  format). Import the result and check every fact: assistants make mistakes, and an online assistant receives
  the CV you send it — the app itself sends nothing.
- Your project is saved automatically (the indicator at the bottom left says _Saved_). It lives in
  `cv.json` inside the data folder: Settings → _Open data folder_.

- Once your CV is open, the app offers a **tour** of about two minutes: where languages, sections, variants,
  designs, export and the ATS review are. _Not now_ asks again next time; _Don't show again_ never does.
  Repeat it any time from **Home**, Settings or **Help → Tutorial**. It follows the interface language, and
  its first step lets you change it.

## Home

The first entry of the navigation (also **File → Home**, Ctrl+Shift+H). It shows the CV you have open and
lets you continue, **start from another CV** (import a file or start empty — it asks first, and the current
CV is backed up so Settings → Backups can bring it back), change the language and appearance, and repeat the
tutorial.

## 2. Editor

- **Content language** (top bar): the language you are editing. Texts that differ per language are typed
  once per language; dates, levels and links are shared. _Add language_ creates a new one; the main language
  is the one used when a translation is missing.
- **Translations** (tab next to the preview): every text still missing in the current language, with a link
  to it. The badges in the section tree count them.
- **Sections** (left): click one to edit it; the check box shows or hides it in the CV; drag the ⠿ handle (or
  focus it and press Space, the arrow keys, Space) to reorder.
- **Items**: open a card to edit it; drag to reorder (the section then keeps your order instead of sorting by
  date), hide an item without deleting it.
- **New section** (+ under the tree): a title and a type — paragraph, bullet list, entries (title, dates,
  details: projects, volunteering, publications…), rated list (skills, languages), tags, key–value pairs or
  links.
- **Section structure** (inside each section): change the section type, duplicate or delete the section, and
  edit its fields — name in each language, type, translatable, required, printed, role in the layout (title,
  period, bullets…), options of a choice field. Before any change that touches data you see what it would do.
  Changing a type **never deletes values**: whatever cannot be converted exactly stays in a hidden
  "… (original)" field.
- **Undo / Redo**: Ctrl+Z / Ctrl+Y (⌘Z / ⇧⌘Z on macOS), the Edit menu or the buttons in the side bar — for
  every change: texts, structure, variants, metadata.
- **Preview** (right): the real PDF, page by page. − / + zoom, the percentage returns to "fit width"; the
  _Magnifier_ enlarges the part of the page under the mouse.
- **Preview in a window of its own**: _Open in window_ in any preview's toolbar (or View → _Preview in Window_,
  Ctrl+Shift+P) shows the same pages in a separate window — on a second screen, for example — always as wide as
  the window: make the window bigger to see them bigger (zoom and the magnifier stay in the docked preview). It
  follows what you do in the main window as you type, unsaved theme changes included: from
  the editor and Themes the active variant in the language you are editing, from Export the language chosen
  there, from Variants → _Compare_ both variants side by side. There is one such window; opening it again
  brings it to the front and switches what it shows. It remembers its size and place, and closes with the
  app.

## 3. Variants

A **variant** is a version of your CV for one kind of application. It never changes your data.

- **Settings**: language, theme, page size, rating style, target position, file name template.
- **Content**: which sections and items it shows, their order, at most N bullets per entry, hide entries that
  ended before a year, and an alternative summary per language.
- **Compare**: two variants side by side.
- **Job offer**: paste a job description. It is analysed on your computer only and not saved. You see which
  key terms your CV covers, which are in your data but hidden in this variant (with a button to show those
  items) and which are missing — those are for you to judge; nothing is rewritten.

## 4. Themes

Three designs are included: **A · Navy Executive**, **B · Teal Sidebar** and **C · Minimal ATS** (the safest
for job portals). The theme editor changes colors, font, sizes, margins and rating style with a live
preview; saving creates your own theme (the built-in ones never change). Contrast warnings tell you when a
text would be hard to read. To make a theme from scratch see [CREATING_THEMES.md](CREATING_THEMES.md).

**Add a theme someone shared with you**

1. Themes → _Import a theme…_ and choose the theme's `.zip` (or, for a theme folder, the `manifest.json`
   inside it).
2. It appears in the list as one of your own themes. If a theme with the same id already exists — a
   built-in one, for example — the new one is added as a copy with "(2)" in its name: nothing is ever
   replaced.
3. Select it, check the preview, the contrast warnings and Export → _ATS review_.

If the file is not a valid theme, the app says why and adds nothing. Only the manifest and its stylesheet
are taken; anything else in the zip, except a README or LICENSE, makes the import fail.

**Use your own font**: Themes → _Typography_ → _Add a font…_, then choose the font's files.

- **Format**: TrueType (`.ttf`). One family at a time: the **regular** file is required; bold, italic and bold
  italic are optional (without them the PDF and Word imitate them, which looks a little worse).
- **Licence**: it must allow embedding in documents. Open licences such as SIL OFL (most of Google Fonts) do;
  many commercial fonts do not, and the app refuses them.
- **Characters**: it must have the accents of Spanish and Portuguese (á é í ó ú ñ ç ã õ…) and the usual
  punctuation; the app lists any that are missing.
- The new font is chosen for the theme you are editing, so the preview shows it at once; save the theme to
  keep it. PDF, HTML and Word files embed it, so they look the same on any computer.
- _Delete_ removes a font you added (to the recycle bin) — not while a theme still uses it: the message
  names the themes.

**Use your own rating icon** (a tooth for a dentist, a leaf for a gardener…) instead of stars:

1. Find a **single-colour SVG with filled shapes**. Outline-only icons draw nothing and are refused; most
   sets have a filled version. Openly licensed sets work well, for example Material Symbols (Apache 2.0) or
   the filled Tabler icons (MIT) — the licence is yours to respect.
2. Themes → _Rating style_ → **Your own icon** → _Add an icon…_. Give it a name and, for each language, what
   one unit is called in plural ("muelas", "dentes", "teeth"): screen readers and Word read "2,5 de 5 muelas".
   Then _Choose the SVG file…_.
3. The icon is chosen for the theme you are editing and the preview shows it at once; save the theme to keep
   it. Colours come from the theme's star colours; a half is the left half filled, as with stars.
4. A variant can use another icon: Variants → _Rating style_ → **Your own icon** → _Rating icon_.
5. Check the Word file too: it carries the icons as pictures with that description.

Only the shapes are kept (no colours, scripts, links or text), resized to the line. _Edit_ changes the name
and unit names; _Delete_ moves the icon to the recycle bin — not while a theme or a variant uses it. Theme
zips carry the theme's icon and the whole-project zip carries all of them; an icon you already have is never
replaced. If a theme names an icon this computer does not have, stars are drawn instead.

**Share a theme**: select it and _Export this theme…_ — the `.cvtheme.zip` holds its manifest and stylesheet,
and your font if it uses one (it is added on the other computer when the theme is imported; the whole-project
zip carries the fonts of your themes too).
Built-in themes can be exported too, as a starting point. **Delete** (your own themes only) moves the
theme's folder to the system's recycle bin.

## 5. Export

Three tabs: **Single file**, **Batch** and **Inspect a file**. The screen remembers the last one.

- **Single file**, in three numbered steps: ① variant, language, theme and page size; ② format and file
  name (the variant's template: `{nombre}`, `{variante}`, `{idioma}`, `{tema}`, `{fecha}`, `{ext}`);
  ③ file metadata. The _Export_ button stays at the bottom of the form, always in view. The preview, _What
  the parser sees_ and the _ATS review_ are on the right.
- **File metadata** (step 3, folded when everything is fine; its badge says _Ready_ or how many fields to
  review): what is written inside the file (title, subject, author, keywords, description,
  category, custom properties such as LinkedIn or availability), editable per variant and language. Empty
  fields use the automatic proposal; placeholders such as `{puesto_objetivo}` are filled in. _Remove
  unnecessary metadata_ leaves out the software name. The notice lists the personal data that travels inside
  the file.
- After saving, the file is **read back** and compared with what was meant to be written; any difference
  is listed.
- **What the parser sees**: the PDF's text in the order an applicant tracking system reads it.
- **ATS review**: automatic checks (reading order, columns, fonts, headings, date formats, contact, length,
  links, hidden or low-contrast text, translations). They warn; they never block.
- **Batch**: several variants × languages × formats into one folder, with progress, verification of every
  file and a Stop button. Files with the same name in that folder are replaced. Before exporting, _Before
  exporting_ shows one row per variant and language — untranslated texts and metadata warnings — and _Review
  properties_ opens that variant and language at step 3 of the Single file tab. The list on the right shows
  every file the batch will write.
- **Inspect a file**: open any PDF or Word file to see the metadata it carries.

## 6. Settings, backups and moving to another computer

- **Backups**: a copy every day you use the app (the last 20 are kept) and before imports, restores and
  migrations. _Back up now_ makes one; _Restore_ replaces the project with a copy (the current project is
  backed up first).
- **Whole project (zip)**: your data, your own themes and rating icons in one file — export it to move to another computer
  or keep it safe; import replaces the current project (a backup is kept).
- **Import another file**: a CV Builder JSON, a seed file or a JSON Resume.
- **About**: the version, the app's licence (MIT) and, under _Licences_, the licences of the software and
  fonts the app includes.

## Glossary

A **?** next to a term explains it in the app (click it or press Enter; Escape closes it). The same
explanations, briefly:

- **ATS** (applicant tracking system): the software many companies use to receive and filter CVs before a
  person reads them. _ATS review_ checks what makes one misread a CV.
- **Parser**: the part of an ATS that reads the text of your file. _What the parser sees_ shows that text in
  its reading order.
- **ATS text**: plain text with no design, for portals that ask you to paste your CV.
- **JSON (CV Builder)**: all your data in every language — a backup, or to move to another computer.
- **JSON Resume**: an open standard for CVs as data (jsonresume.org), which some sites import.
- **Metadata / file properties**: information stored inside the PDF or Word file (title, author, keywords…),
  not printed on the page.
- **File name template**: how exported files are named; `{nombre}`, `{variante}`, `{idioma}`, `{tema}`,
  `{fecha}`, `{ext}` are replaced.
- **Content language** and **main language**: the language you write in; the main one fills any missing
  translation.
- **Target role**: the job a variant is for; `{puesto_objetivo}` puts it into file properties.
- **Offer matching**: comparing a job offer's words with your CV, on your computer only.
- **≈ Arial, ≈ Calibri**: fonts with the same measurements as those, so Word files keep their layout.
- **Backups** and **project zip**: automatic copies on this computer, and one file with everything to move or
  keep safe.

## 7. Privacy

Nothing is sent anywhere: the app blocks network requests and opens links only in your browser. Exported
files contain what you see in the metadata panel and nothing else — no computer paths, no system user name.
