/**
 * What a theme's stylesheet may do (ADR 0035). A shared theme is untrusted: it must not load anything from elsewhere
 * (a tracker in every CV opened with it — SA-20261223-05, -07) and must not hide text or write text of its own, which
 * would end up in the PDF's text layer that applicant tracking systems read (SA-20261223-04).
 *
 * The rules are deliberately narrow — the built-in themes need none of what they refuse — and they read the
 * stylesheet after removing comments as a browser would and refusing CSS escapes, so a forbidden word cannot be
 * spelled another way. What is not a stylesheet a person would write (one endless declaration) is refused before the
 * rules run, so reading one always takes milliseconds.
 * They cannot catch every way CSS could make text hard to see; the contrast check of the manifest's colors and the
 * user's own look at the preview remain part of the defence.
 */

export type StylesheetProblemCode = 'remoteContent' | 'hiddenText';

export interface StylesheetProblem {
  code: StylesheetProblemCode;
  /** English, for logs and the error detail: what was found. */
  detail: string;
}

interface Rule {
  code: StylesheetProblemCode;
  pattern: RegExp;
  detail: string;
}

/** What a property may not hold: `property` finds each declaration, up to its end, and `value` is looked for in it. */
interface ValueRule {
  code: StylesheetProblemCode;
  property: RegExp;
  value: RegExp;
  detail: string;
}

const RULES: readonly Rule[] = [
  // Anything that could fetch a resource.
  { code: 'remoteContent', pattern: /@import\b/i, detail: '@import' },
  { code: 'remoteContent', pattern: /@font-face\b/i, detail: '@font-face (fonts come from the manifest)' },
  {
    code: 'remoteContent',
    pattern: /\b(?:-webkit-)?(?:image-set|image|cross-fade|element|src)\s*\(/i,
    detail: 'an image or source function',
  },
  {
    code: 'remoteContent',
    pattern: /\burl\s*\((?!\s*(?:['"]\s*)?(?:data:|#))/i,
    detail: 'url() other than data: or #',
  },
  {
    // `@property` could give a token another value, `@layer` or `@container` another order: themes need none of them.
    code: 'hiddenText',
    pattern: /@(?!(?:media|page|supports|charset|import|font-face|counter-style)\b)[-\w]*/i,
    detail: 'an at-rule other than @media, @page, @supports and @charset',
  },
  // Text added by the stylesheet, or hidden by it.
  {
    code: 'hiddenText',
    pattern: /\bcontent\s*:(?!\s*(?:none|normal|""|'')\s*[;}!])/i,
    detail: 'content: with text',
  },
  { code: 'hiddenText', pattern: /\bopacity\s*:/i, detail: 'opacity' },
  { code: 'hiddenText', pattern: /\bvisibility\s*:\s*(?:hidden|collapse)/i, detail: 'visibility: hidden' },
  { code: 'hiddenText', pattern: /\btransparent\b/i, detail: 'a transparent color' },
  {
    code: 'hiddenText',
    pattern: /\b(?:font-size|line-height)\s*:\s*(?:0+(?:\.0*)?|\.0+)(?:[a-z%]+)?\s*[;}!]/i,
    detail: 'a zero font size or line height',
  },
  {
    code: 'hiddenText',
    pattern: /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\s*\(/i,
    detail: 'a color function (colors come from the manifest)',
  },
  { code: 'hiddenText', pattern: /#(?:[0-9a-f]{4}|[0-9a-f]{8})\b/i, detail: 'a color with transparency' },
  {
    // Text colors come from the manifest's tokens, whose contrast is checked; `color: #fff` on white is not.
    code: 'hiddenText',
    pattern:
      /(?<![-\w])(?:-webkit-text-fill-color|color)\s*:(?!\s*(?:var\(\s*--cv-(?![a-z-]*-bg\s*\))[a-z-]+\s*\)|inherit|currentcolor)\s*(?:!important\s*)?[;}])/i,
    detail: 'a text color that is not one of the text tokens',
  },
  {
    // Backgrounds come from the background tokens: text in a background painted with a text token disappears.
    code: 'hiddenText',
    pattern:
      /(?<![-\w])background(?:-color)?\s*:(?!\s*(?:var\(\s*--cv-[a-z-]*-bg\s*\)|none|url\(data:\))\s*(?:!important\s*)?[;}])/i,
    detail: 'a background that is not one of the background tokens',
  },
  {
    // Redefining a token (`--cv-text: #fff`) or adding one would get around the two rules above.
    code: 'hiddenText',
    pattern: /(?:^|[{;\s])--[\w-]+\s*:/,
    detail: 'a custom property (tokens come from the manifest)',
  },
  { code: 'hiddenText', pattern: /@counter-style\b/i, detail: '@counter-style' },
  { code: 'hiddenText', pattern: /\b(?:transform|scale|zoom)\s*:/i, detail: 'transform, scale or zoom' },
  { code: 'hiddenText', pattern: /\boverflow(?:-[xy])?\s*:\s*(?:hidden|clip)/i, detail: 'overflow: hidden' },
  { code: 'hiddenText', pattern: /\bline-clamp\s*:/i, detail: 'line-clamp' },
  { code: 'hiddenText', pattern: /\btext-indent\s*:\s*-/i, detail: 'a negative text-indent' },
  { code: 'hiddenText', pattern: /\b(?:clip|clip-path|mask|mask-image)\s*:/i, detail: 'clip or mask' },
  { code: 'hiddenText', pattern: /\bfilter\s*:/i, detail: 'filter' },
  { code: 'hiddenText', pattern: /\bmix-blend-mode\s*:/i, detail: 'mix-blend-mode' },
];

/** Apart from the rules above because the value is read once, and not from every place it could start in. */
const VALUE_RULES: readonly ValueRule[] = [
  {
    code: 'hiddenText',
    property: /\blist-style(?:-type)?\s*:([^;}]*)/gi,
    value: /["']/,
    detail: 'list markers with text',
  },
  {
    code: 'hiddenText',
    property: /\bfont\s*:([^;}]*)/gi,
    value: /(?<![\w.#-])(?:0+(?:\.0*)?|\.0+)(?:[a-z%]+)?(?=[\s/]|$)/i,
    detail: 'a zero size in the font shorthand',
  },
];

/** Smallest readable font size per unit; below it the text is there for parsers, not for people. */
const MIN_FONT_SIZE: Record<string, number> = { em: 0.5, rem: 0.5, '%': 50, px: 6, pt: 5, '': 0.0001 };

/** Sizes the check cannot judge (`0.01cm`, `1vw`, `calc(…)`) count as tiny: themes size text in em, rem, %, px or pt. */
function tinyFontSize(text: string): boolean {
  for (const m of text.matchAll(/\bfont-size\s*:\s*([^;}]*)/gi)) {
    const size = (m[1] ?? '').replace(/!\s*important/i, '').trim();
    const number = /^(\d+(?:\.\d+)?|\.\d+)(em|rem|%|px|pt)?$/i.exec(size);
    if (number) {
      const min = MIN_FONT_SIZE[(number[2] ?? '').toLowerCase()];
      if (min !== undefined && Number(number[1]) < min) return true;
    } else if (/\d|\(/.test(size) && !/^var\(\s*--cv-size\s*\)$/i.test(size)) {
      return true;
    }
  }
  // The same in the `font` shorthand, where a number without a unit is a weight or a line height.
  for (const m of text.matchAll(/\bfont\s*:([^;}]*)/gi)) {
    const value = (m[1] ?? '').replace(/"[^"]*"|'[^']*'/g, '');
    if (/\b(?:calc|min|max|clamp)\(/i.test(value)) return true;
    for (const size of value.matchAll(/(?<![\w.#-])(\d+(?:\.\d+)?|\.\d+)([a-z%]+)/gi)) {
      const min = MIN_FONT_SIZE[(size[2] ?? '').toLowerCase()];
      if (min === undefined || Number(size[1]) < min) return true;
    }
  }
  return false;
}

/**
 * Stylesheets that earlier versions of the app wrote themselves: a user theme saved from `teal-sidebar` before 0.1.2
 * copied its sidebar footnote color, a literal the policy now refuses. That one declaration becomes the token it
 * stood for, so those themes keep loading (found in review).
 */
export function upgradeLegacyStylesheet(css: string): string {
  return css.replace(
    /(\.cv-sidebar \.cv-footnote\s*\{\s*color:\s*)#c6d5d7(\s*;)/g,
    '$1var(--cv-sidebar-text)$2',
  );
}

/**
 * One step of a stylesheet, as a browser reads it: a comment (an unclosed one hides the rest), an embedded `data:` file,
 * a string (it ends at its quote or at the end of the line) or any other character. Escapes need no care: a stylesheet
 * with one is refused.
 */
const CSS_STEP =
  /(\/\*[\s\S]*?(?:\*\/|$))|((?<![-\w\\\u0080-\uffff])[uU][rR][lL]\([ \t\n\r\f]*(?:"data:[^"\\\n\r\f]*"|'data:[^'\\\n\r\f]*'|data:[^"'()\\\s]*)[ \t\n\r\f]*\))|"[^"\n\r\f]*(?:"|(?=[\n\r\f])|$)|'[^'\n\r\f]*(?:'|(?=[\n\r\f])|$)|[\s\S]/g;

/**
 * True when some `url(…)` could change where the strings and comments after it start: a comment mark, another `url(`
 * or a stray quote inside, or no end. In an unquoted `url(…)` a browser sees neither strings nor comments, and what
 * counts as one depends on the characters before it; refusing these keeps that question out of the policy.
 */
function hasAmbiguousUrl(css: string): boolean {
  const start = /url\(/gi;
  while (start.exec(css) !== null) {
    const end = css.indexOf(')', start.lastIndex);
    if (end === -1) return true;
    const inside = css.slice(start.lastIndex, end);
    if (/\/\*|\*\/|url\(/i.test(inside)) return true;
    if (/["']/.test(inside) && !/^[ \t\n\r\f]*["']/.test(inside)) return true;
    start.lastIndex = end;
  }
  return false;
}

/**
 * Longest text between one `;` or `}` and the next, embedded files aside: far longer than any real declaration or list
 * of selectors. The rules read a stylesheet in a time that grows with its size; this keeps one that did not from
 * reading an endless declaration from every place it could start in.
 */
const MAX_DECLARATION_LENGTH = 20_000;

/**
 * The stylesheet without its comments and without what its `data:` files hold, and whether a comment mark sits where
 * a browser sees none: no theme needs that, and it is how a rule could hide from the ones below (SA-20261223-27).
 */
function readComments(css: string): { text: string; falseMark: boolean } {
  let falseMark = hasAmbiguousUrl(css);
  const text = css.replace(
    CSS_STEP,
    (step: string, comment: string | undefined, file: string | undefined) => {
      if (comment !== undefined) return ' ';
      if (step.length > 1 && /\/\*|\*\//.test(step)) falseMark = true;
      return file === undefined ? step : 'url(data:)';
    },
  );
  return { text, falseMark };
}

/** Every problem found, in rule order; empty when the stylesheet may be used. */
export function stylesheetProblems(css: string): StylesheetProblem[] {
  const { text, falseMark } = readComments(css);
  const problems: StylesheetProblem[] = [];
  if (falseMark) problems.push({ code: 'hiddenText', detail: 'a comment mark inside a string or url()' });
  // Escapes (`\75rl(`, `@\69mport`) would let any rule below be spelled differently: themes never need them.
  if (text.includes('\\')) problems.push({ code: 'remoteContent', detail: 'a CSS escape (\\)' });
  if (text.split(/[;}]/).some((piece) => piece.length > MAX_DECLARATION_LENGTH)) {
    const detail = `a declaration longer than ${String(MAX_DECLARATION_LENGTH)} characters`;
    return [...problems, { code: 'hiddenText', detail }];
  }
  for (const rule of RULES) {
    if (rule.pattern.test(text)) problems.push({ code: rule.code, detail: rule.detail });
  }
  for (const { code, property, value, detail } of VALUE_RULES) {
    if ([...text.matchAll(property)].some((m) => value.test(m[1] ?? ''))) problems.push({ code, detail });
  }
  if (tinyFontSize(text)) problems.push({ code: 'hiddenText', detail: 'a font size too small to read' });
  return problems;
}

/** The first problem, for an import that refuses the theme; null when it may be used. */
export function firstStylesheetProblem(css: string): StylesheetProblem | null {
  return stylesheetProblems(css)[0] ?? null;
}
