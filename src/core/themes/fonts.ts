/**
 * Fonts bundled with the app (resources/fonts), so PDFs look identical on Windows, macOS
 * and Linux and never depend on system fonts. Licenses ship next to the files.
 */
export interface BundledFont {
  family: string;
  license: string;
  /** Paths relative to resources/fonts. */
  files: { regular: string; bold: string; italic: string; boldItalic: string };
}

export const BUNDLED_FONTS: readonly BundledFont[] = [
  {
    // Metric-compatible with Arial/Helvetica (the reference designs).
    family: 'Arimo',
    license: 'SIL Open Font License 1.1 (resources/fonts/arimo/OFL.txt)',
    files: {
      regular: 'arimo/Arimo-Regular.ttf',
      bold: 'arimo/Arimo-Bold.ttf',
      italic: 'arimo/Arimo-Italic.ttf',
      boldItalic: 'arimo/Arimo-BoldItalic.ttf',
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
