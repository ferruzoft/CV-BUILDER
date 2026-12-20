# Prompt to convert your CV with an AI assistant

1. Copy the text between the lines below into your AI assistant.
2. Attach your current CV (PDF or Word) and the file `cv-example.json` from this kit.
3. Save the answer as `my-cv.json` and import it in CV Builder (**Import JSON file…**).
4. Read the imported CV carefully: check every date, name and number.

Privacy: the app sends nothing anywhere, but the assistant receives what you attach. Remove anything you do
not want to share first.

---

I am attaching my CV and a file named cv-example.json. Rewrite my CV as JSON with exactly the same
structure as cv-example.json:

- Use the same keys and nesting. Do not add or rename keys. Keep "schemaVersion": 1.
- Write my texts in English, as "en" values; set "defaultLocale" to "en" and "locales" to ["en"].
  If my CV is in another language, translate it faithfully.
- Use only information that is in my CV. Never invent jobs, dates, numbers, skills or certifications.
  If something is missing, leave the field out or use an empty list [].
- Dates as "YYYY" or "YYYY-MM". For a current job, "end": null.
- Each list item needs an "id": short, unique in its list, with lowercase letters, digits and dashes.
- Put achievements of each job in "bullets", one per item, starting with a verb.
- Skills: give "rating" from 0 to 5 in steps of 0.5 only if my CV shows a level; otherwise use 3.
- Certifications: "status" is "completed" or "inProgress".
- Answer with the JSON only, complete and valid, without comments or explanations.

---
