/**
 * File names from templates such as `CV_{nombre}_{variante}_{idioma}.{ext}`.
 * Safe on Windows, macOS and Linux: no reserved characters, no reserved device names
 * (CON, NUL, COM1…), no trailing dots/spaces, bounded length.
 */
import { clipText, trimEndOf } from '../util/text';

export interface FilenameContext {
  name: string;
  variant: string;
  locale: string;
  theme: string;
  ext: string;
  date?: Date;
}

export interface FilenameOptions {
  /** Transliterate to ASCII (default true): some upload portals mangle accented names. */
  ascii?: boolean;
  maxLength?: number;
}

/** A map and not an object, where `{constructor}` would find something too. */
const PLACEHOLDERS = new Map<string, keyof FilenameContext>([
  ['nombre', 'name'],
  ['name', 'name'],
  ['variante', 'variant'],
  ['variant', 'variant'],
  ['idioma', 'locale'],
  ['locale', 'locale'],
  ['lang', 'locale'],
  ['tema', 'theme'],
  ['theme', 'theme'],
  ['fecha', 'date'],
  ['date', 'date'],
  ['ext', 'ext'],
]);

/**
 * More than any file name keeps, of one value and of the whole name. Hundreds of names are written at once (a batch,
 * the export screen), so cleaning each one has to cost nothing (SA-20261223-25).
 */
const MAX_VALUE_LENGTH = 500;
const MAX_NAME_LENGTH = 1000;
/** What a name may not start or end with. */
const EDGES = '._- ';

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

function toAscii(text: string): string {
  return text
    .replace(/\s/g, ' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[øØ]/g, 'o')
    .replace(/[^\x20-\x7E]/g, '');
}

/** One template value: invalid characters removed, whitespace → "_". */
export function sanitizeSegment(value: string, ascii = true): string {
  const base = ascii ? toAscii(value) : value;
  return (
    base
      .trim()
      .replace(/\s+/g, '_')
      .replace(/[<>:"/\\|?*]/g, '')
      // eslint-disable-next-line no-control-regex -- control characters are invalid in file names
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/_+/g, '_')
  );
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function renderFilename(
  template: string,
  ctx: FilenameContext,
  options: FilenameOptions = {},
): string {
  const ascii = options.ascii ?? true;
  const maxLength = options.maxLength ?? 180;
  const ext = sanitizeSegment(ctx.ext, true).replace(/^\.+/, '').toLowerCase() || 'txt';

  let name = template.replace(/\{([a-zA-Z]+)\}/g, (_m, key: string) => {
    const mapped = PLACEHOLDERS.get(key.toLowerCase());
    if (mapped === undefined) return '';
    if (mapped === 'date') return isoDate(ctx.date ?? new Date());
    if (mapped === 'ext') return ext;
    return sanitizeSegment(clipText(ctx[mapped], MAX_VALUE_LENGTH), ascii);
  });
  name = sanitizeSegment(clipText(name, MAX_NAME_LENGTH), ascii).replace(/[{}]/g, '');

  // Split off the extension, then clean the stem.
  if (name.toLowerCase().endsWith(`.${ext}`)) name = name.slice(0, -(ext.length + 1));
  let stem = trimEndOf(name, EDGES)
    .replace(/^[._\s-]+/g, '')
    .replace(/_+/g, '_')
    .replace(/\._|_\./g, '.');
  if (stem === '') stem = 'CV';
  if (WINDOWS_RESERVED.test(stem.split('.')[0] ?? '')) stem = `_${stem}`;
  const limit = Math.max(1, maxLength - ext.length - 1);
  if (stem.length > limit) stem = trimEndOf(stem.slice(0, limit), EDGES);
  return `${stem}.${ext}`;
}

/**
 * Reduces a file name proposed by the UI to a bare, safe name with the right extension.
 * Directory parts are dropped: the renderer can never choose where a file is written.
 */
export function safeFileName(proposed: string, ext: string): string {
  const base = proposed.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const stemRaw = dot > 0 ? base.slice(0, dot) : base;
  const stem = sanitizeSegment(stemRaw, false).replace(/^\.+|\.+$/g, '');
  const safeStem = stem === '' ? 'CV' : WINDOWS_RESERVED.test(stem) ? `_${stem}` : stem;
  return `${safeStem}.${ext}`;
}

/**
 * Makes names unique within a batch (case-insensitive, as on Windows and macOS):
 * `CV.pdf`, `CV (2).pdf`, `CV (3).pdf`…
 */
export function uniqueFileNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let candidate = name;
    for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${stem} (${String(n)})${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
  });
}
