/**
 * Fonts a theme may use: the ones bundled with the app (resources/fonts), so PDFs look identical on Windows,
 * macOS and Linux and never depend on system fonts (licences ship next to the files), plus the user's own
 * fonts (<userData>/fonts, ADR 0022), registered by main when it loads them.
 */
export interface FontFamily {
  family: string;
  /** `bundled`: files under resources/fonts; `user`: under <userData>/fonts. */
  source: 'bundled' | 'user';
  category: 'sans-serif' | 'serif';
  /** System font with the same metrics, when there is one (useful for DOCX fallbacks). */
  metricCompatibleWith?: string;
  /**
   * Natural line height of the font (hhea ascender − descender + line gap, over units per em). Word's
   * "multiple" line spacing multiplies this, CSS line-height multiplies the font size; DOCX export
   * divides by it so `lineHeight: 1.15` looks the same in both.
   */
  lineRatio: number;
  license: string;
  /**
   * Paths relative to the source's folder. Regular is always there; a user font may lack the other styles
   * (the browser and Word then synthesize them).
   */
  files: { regular: string; bold?: string; italic?: string; boldItalic?: string };
}

/** @deprecated name kept for readability where only bundled fonts are meant. */
export type BundledFont = FontFamily;

export const BUNDLED_FONTS: readonly FontFamily[] = [
  {
    // Metric-compatible with Arial/Helvetica (the reference designs).
    family: 'Arimo',
    source: 'bundled',
    lineRatio: 1.15,
    category: 'sans-serif',
    metricCompatibleWith: 'Arial',
    license: 'SIL Open Font License 1.1 (resources/fonts/arimo/OFL.txt)',
    files: {
      regular: 'arimo/Arimo-Regular.ttf',
      bold: 'arimo/Arimo-Bold.ttf',
      italic: 'arimo/Arimo-Italic.ttf',
      boldItalic: 'arimo/Arimo-BoldItalic.ttf',
    },
  },
  {
    family: 'Carlito',
    source: 'bundled',
    lineRatio: 1.2207,
    category: 'sans-serif',
    metricCompatibleWith: 'Calibri',
    license: 'SIL Open Font License 1.1 (resources/fonts/carlito/OFL.txt)',
    files: {
      regular: 'carlito/Carlito-Regular.ttf',
      bold: 'carlito/Carlito-Bold.ttf',
      italic: 'carlito/Carlito-Italic.ttf',
      boldItalic: 'carlito/Carlito-BoldItalic.ttf',
    },
  },
  {
    family: 'Lato',
    source: 'bundled',
    lineRatio: 1.2,
    category: 'sans-serif',
    license: 'SIL Open Font License 1.1 (resources/fonts/lato/OFL.txt)',
    files: {
      regular: 'lato/Lato-Regular.ttf',
      bold: 'lato/Lato-Bold.ttf',
      italic: 'lato/Lato-Italic.ttf',
      boldItalic: 'lato/Lato-BoldItalic.ttf',
    },
  },
  {
    family: 'PT Serif',
    source: 'bundled',
    lineRatio: 1.325,
    category: 'serif',
    license: 'SIL Open Font License 1.1 (resources/fonts/pt-serif/OFL.txt)',
    files: {
      regular: 'pt-serif/PT_Serif-Web-Regular.ttf',
      bold: 'pt-serif/PT_Serif-Web-Bold.ttf',
      italic: 'pt-serif/PT_Serif-Web-Italic.ttf',
      boldItalic: 'pt-serif/PT_Serif-Web-BoldItalic.ttf',
    },
  },
];

/**
 * Characters a font family name may have. Family names come from font files and shared themes (untrusted)
 * and end up inside CSS strings and Word XML: no quotes, backslashes, angle brackets, braces or semicolons.
 */
export const SAFE_FAMILY_NAME = /^[\p{L}\p{N} '._-]{1,100}$/u;

export function isSafeFamilyName(name: string): boolean {
  return SAFE_FAMILY_NAME.test(name);
}

let userFonts: readonly FontFamily[] = [];

/** Main registers the user's fonts after loading them (and again after adding or deleting one). */
export function registerUserFonts(fonts: readonly FontFamily[]): void {
  userFonts = fonts.filter(
    (f) =>
      f.source === 'user' &&
      isSafeFamilyName(f.family) &&
      !BUNDLED_FONTS.some((b) => sameFamily(b.family, f.family)),
  );
}

export function allFonts(): readonly FontFamily[] {
  return [...BUNDLED_FONTS, ...userFonts];
}

export function sameFamily(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** A bundled font first, then a user font with that family name. */
export function findFont(family: string): FontFamily | undefined {
  return allFonts().find((f) => sameFamily(f.family, family));
}

/** @font-face rules; `urlFor` maps a font file to a URL (app:// for printing, data: for standalone HTML). */
export function fontFaceCss(font: FontFamily, urlFor: (file: string) => string): string {
  const faces: [keyof FontFamily['files'], number, string][] = [
    ['regular', 400, 'normal'],
    ['bold', 700, 'normal'],
    ['italic', 400, 'italic'],
    ['boldItalic', 700, 'italic'],
  ];
  // Only the styles the family has: a missing one is synthesized by the browser.
  return faces
    .flatMap(([key, weight, style]) => {
      const file = font.files[key];
      return file === undefined
        ? []
        : [
            `@font-face{font-family:"${font.family}";font-weight:${String(weight)};font-style:${style};` +
              `src:url("${urlFor(file)}") format("truetype");}`,
          ];
    })
    .join('\n');
}
