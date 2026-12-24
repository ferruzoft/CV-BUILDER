# Settings, backups and moving

Your CV lives on this computer, in readable files, with automatic copies.

![Interface language (1), the whole project as a zip (2) and backups (3)](../images/en/settings.webp)

1. **Interface language** and **Appearance** change the app only; your CV keeps its theme's colours.
2. **Whole project (zip)**: your data in every language, your themes, fonts and rating icons in one file. **Export
   project (.zip)…** to move to another computer or keep a copy elsewhere; **Import project (.zip)…** replaces the
   current project (a backup is kept first).
3. **Backups**: a copy every day you use the app (the last 20) and before imports and restores. **Back up now**
   makes one; **Restore** brings one back. Importing and restoring ask first.

## If a file is refused

![What to fix: the place in the file (1), the line itself (2) and the list to copy (3)](../images/en/import-problems.webp)

When a JSON file cannot be imported, the app says what to fix, and your CV stays as it was:

1. The line and column, and the place in the CV, with the item's name.
2. What is wrong, what goes there, and that line of the file.
3. **Copy details** copies the list, to fix the file in a text editor or to send it to whoever made it. It contains
   pieces of your file.

Fix it, save the file and import it again. A comma or quotation mark out of place hides the rest, so those errors come
one at a time. If the file is too large, the app says which part takes up the most.

## If something was left out

![The notice after importing (1) and what the file had that is not in your CV (2)](../images/en/left-out.webp)

A file can be imported and still have something the app did not use: a misspelt name (`experiencia` instead of
`experience`), a part written twice, a date it cannot read. The notice lists it, with its line and, when there is a
similar name, that name. Fix the file and import it again, or add what is missing in the editor.

Your own notes are not listed: any name that starts with `$`, `_` or `//`.

## Where your data lives

**Open data folder** shows it. On Windows it is `%APPDATA%\CV Builder\data\`, on macOS
`~/Library/Application Support/CV Builder/data/` and on Linux `~/.config/CV Builder/data/`. Updating or
uninstalling the app does not touch it.

> Backups stay on this computer: keep the project zip somewhere else too.
