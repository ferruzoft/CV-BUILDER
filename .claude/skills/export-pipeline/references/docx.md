# DOCX — how it works and what bit us (ADR 0012)

Pipeline: `resolveCv` → `renderDocx` (`src/core/export/docx.ts`) → `Packer.pack(doc, 'uint8array')` →
`finishDocx` (rewrites `docProps/core.xml` + `app.xml`, adds `w:altName` fallback) → write →
`readDocxMetadata` → `verifyDocxMetadata` (fields, custom properties, embedded font, alt text on pictures).

## Rules

- Mirror `renderHtml`: same display modes, `hideRoles`, `useShortTitle`, `titleAlias`, reading order.
  A display mode added to HTML needs its DOCX branch in `sectionBody`/`sectionUnits`.
- Look comes from tokens + the manifest's optional `docx` block; never hard-code a theme id or color.
- Ratings: `ratingImage()` PNG + `ratingAltText()` description; skill name stays a text run. Text style
  stays text. Pass `deflate` in (main/tests use `zlib.deflateSync`); `src/core` has no Node built-ins.
- `docx` option objects are typed with exact optional properties: wrap them in `defined()` instead of
  passing `undefined`.
- Uppercase headings use `allCaps` (w:caps): the stored text keeps its case, which is what text checks see.

## Word behaviour (verified in Word 365, keep in mind before "simplifying")

- `keepNext` is ignored inside a table cell once the row breaks across pages → sidebar layouts use one
  unsplittable row per main block, a vertically merged sidebar cell and a final splittable filler row.
  Without the filler row a sidebar longer than the main column leaves half a page blank.
- The bottom margin of a vertically merged cell counts in its first row only → it is a spacer paragraph.
- "Multiple" line spacing multiplies the font's natural line height: divide by `BundledFont.lineRatio`.
- Word needs a paragraph after a table at the end of the body (`tinyParagraph()`).

## Checking it

- Unit: `tests/unit/core/docx.test.ts` (XML well-formed with @xmldom, text parity per display mode,
  pictures/alt text, metadata round-trip and tampering, font embedding, page size and margins).
- E2E: `tests/e2e/export.spec.ts` exports theme A in Spanish/A4 through the UI and inspects the file.
- Visual (Windows with Word): export with the verify skill's `export-cv.cjs --formats docx`, then convert
  with Word COM and read the PDF:
  `$w=New-Object -ComObject Word.Application; $d=$w.Documents.Open($in,$false,$true,$false); $d.ExportAsFixedFormat($out,17); $d.Close($false); $w.Quit()`
  Opening without a repair prompt is the strongest validity check available.
