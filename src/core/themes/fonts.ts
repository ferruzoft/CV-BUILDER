/**
 * Fonts bundled with the app (resources/fonts), so PDFs look identical on Windows, macOS
 * and Linux and never depend on system fonts. Licenses ship next to the files.
 */
export interface BundledFont {
  family: string;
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
  /** Paths relative to resources/fonts. */
  files: { regular: string; bold: string; italic: string; boldItalic: string };
}

export const BUNDLED_FONTS: readonly BundledFont[] = [
  {
    // Metric-compatible with Arial/Helvetica (the reference designs).
    family: 'Arimo',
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

export function findFont(family: string): BundledFont | undefined {
  return BUNDLED_FONTS.find((f) => f.family.toLowerCase() === family.toLowerCase());
}

/** @font-face rules; `urlFor` maps a font file to a URL (app:// for printing, data: for standalone HTML). */
export function fontFaceCss(font: BundledFont, urlFor: (file: string) => string): string {
  const faces: [keyof BundledFont['files'], number, string][] = [
    ['regular', 400, 'normal'],
    ['bold', 700, 'normal'],
    ['italic', 400, 'italic'],
    ['boldItalic', 700, 'italic'],
  ];
  return faces
    .map(
      ([key, weight, style]) =>
        `@font-face{font-family:"${font.family}";font-weight:${weight};font-style:${style};` +
        `src:url("${urlFor(font.files[key])}") format("truetype");}`,
    )
    .join('\n');
}
