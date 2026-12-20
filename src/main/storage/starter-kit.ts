/**
 * The starter kit zip (backlog item 14, ADR 0023): `cv-example.json` in the chosen language (plus a second
 * one), `README.md` and `AI-PROMPT.md` in that language. Built from resources/starter-kit; pure Node.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import JSZip from 'jszip';
import { starterExample, type StarterLanguage } from '@core/starter/starter-kit';
import { toPrettyJson } from './atomic-write';

export async function buildStarterKit(dir: string, language: StarterLanguage): Promise<Uint8Array> {
  const master = JSON.parse(await readFile(join(dir, 'cv-example.master.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  const zip = new JSZip();
  zip.file('cv-example.json', toPrettyJson(starterExample(master, language)));
  zip.file('README.md', await readFile(join(dir, language, 'README.md')));
  zip.file('AI-PROMPT.md', await readFile(join(dir, language, 'AI-PROMPT.md')));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
