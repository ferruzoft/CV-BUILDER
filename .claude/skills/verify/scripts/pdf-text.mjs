#!/usr/bin/env node
/**
 * Prints page count, page size, document metadata and the text of each PDF in content order —
 * what an ATS parser reads. Usage: node pdf-text.mjs <repoRoot> <file.pdf> [more.pdf ...] [--lines N]
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const root = args.shift();
const linesIdx = args.indexOf('--lines');
const maxLines = linesIdx >= 0 ? Number(args.splice(linesIdx, 2)[1]) : 80;
if (!root || args.length === 0) {
  console.error('Usage: node pdf-text.mjs <repoRoot> <file.pdf> [...] [--lines N]');
  process.exit(1);
}
const pdfjs = await import(pathToFileURL(join(root, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs')).href);

for (const file of args) {
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)) });
  const doc = await task.promise;
  const first = await doc.getPage(1);
  const { width, height } = first.getViewport({ scale: 1 });
  const { info } = await doc.getMetadata();
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    text += `--- page ${n} ---\n`;
    for (const item of content.items) if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '');
    text += '\n';
  }
  console.log(`=== ${file}`);
  console.log(`pages=${doc.numPages} size=${Math.round(width)}x${Math.round(height)}pt`);
  console.log(
    `title="${info.Title ?? ''}" author="${info.Author ?? ''}" lang="${info.Language ?? ''}" producer="${info.Producer ?? ''}"`,
  );
  console.log(text.split('\n').slice(0, maxLines).join('\n'));
  await task.destroy();
}
