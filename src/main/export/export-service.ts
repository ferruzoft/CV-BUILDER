/**
 * Export pipeline (main process):
 *   document + variant ──resolveCv──▶ ResolvedCv ──renderer──▶ bytes
 *   PDF: HTML ──printToPDF (tagged)──▶ PDF ──writePdfMetadata──▶ PDF ──readPdfMetadata──▶ verification
 *   DOCX: renderDocx (embedded theme font, ratings as PNG) ──readDocxMetadata──▶ verification
 */
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument } from '@cantoo/pdf-lib';
import { renderDocx, type DocxFontFiles } from '@core/export/docx';
import { readDocxMetadata, verifyDocxMetadata, type DocxMetadataRead } from '@core/export/docx-metadata';
import { FORMAT_EXTENSION, themeResolveOptions, type ExportFormat } from '@core/export/formats';
import { toJsonResume } from '@core/export/json-resume';
import {
  readPdfMetadata,
  verifyPdfMetadata,
  type MetadataMismatch,
  type PdfMetadataRead,
} from '@core/export/pdf-metadata';
import { writePdfMetadata } from '@core/export/pdf-metadata';
import { renderMarkdown, renderPlainText } from '@core/export/text-formats';
import type { CvDocument } from '@core/model/schema';
import { renderHtml, STANDALONE_HTML_CSP } from '@core/render/html';
import type { RatingIcon } from '@core/rating/icon';
import { resolveCv } from '@core/resolver/resolve';
import type { ResolvedCv } from '@core/resolver/types';
import { BUNDLED_FONTS, findFont, fontFaceCss, type FontFamily } from '@core/themes/fonts';
import { applyThemePatch, type Theme, type ThemePatch } from '@core/themes/manifest';
import { DEFAULT_THEME_ID, type Variant } from '@core/variants/schema';
import { APP_HOST, APP_SCHEME } from '@shared/url-policy';
import type { PdfPrinter } from '../render/pdf-printer';
import { atomicWriteFile } from '../storage/atomic-write';

export interface BuiltExport {
  bytes: Uint8Array;
  cv: ResolvedCv;
  pageCount: number | null;
  skippedProperties: string[];
  /** DOCX: the font family embedded in the file (checked on read-back). */
  embeddedFont?: string;
}

export interface Verification {
  ok: boolean;
  mismatches: MetadataMismatch[];
  pdf: PdfMetadataRead | null;
  docx: DocxMetadataRead | null;
}

export class ExportService {
  private dataUriCache = new Map<string, string>();
  private fontCache = new Map<string, Uint8Array>();

  constructor(
    private readonly printer: PdfPrinter,
    private readonly themes: () => Promise<Theme[]>,
    private readonly fontsDir: string,
    /** The user's fonts (<userData>/fonts, ADR 0022). */
    private readonly userFontsDir: string,
    /** The user's rating icons (ADR 0024). */
    private readonly icons: () => Promise<readonly RatingIcon[]> = () => Promise.resolve([]),
  ) {}

  /** The theme by id (default theme if missing), with unsaved editor changes applied when given. */
  async theme(id: string, patch?: ThemePatch): Promise<Theme> {
    const all = await this.themes();
    const theme =
      all.find((t) => t.manifest.id === id) ?? all.find((t) => t.manifest.id === DEFAULT_THEME_ID) ?? all[0];
    if (!theme) throw new Error('No themes are available.');
    return patch ? { ...theme, manifest: applyThemePatch(theme.manifest, patch) } : theme;
  }

  async resolve(doc: CvDocument, variant: Variant, theme: Theme, now?: Date): Promise<ResolvedCv> {
    return resolveCv(
      doc,
      { ...variant, themeId: theme.manifest.id },
      { ...themeResolveOptions(theme), ratingIcons: await this.icons(), ...(now ? { now } : {}) },
    );
  }

  /** `print`: fonts from app://; `standalone`: fonts embedded as data: URIs (self-contained HTML file). */
  async html(cv: ResolvedCv, theme: Theme, mode: 'print' | 'standalone'): Promise<string> {
    const font = findFont(theme.manifest.font) ?? BUNDLED_FONTS[0];
    if (!font) throw new Error('No bundled font.');
    let fontFaces: string;
    if (mode === 'print') {
      const route = font.source === 'user' ? 'user-fonts' : 'fonts';
      fontFaces = fontFaceCss(font, (file) => `${APP_SCHEME}://${APP_HOST}/${route}/${file}`);
    } else {
      const uris = new Map<string, string>();
      for (const file of Object.values(font.files)) uris.set(file, await this.dataUri(font, file));
      fontFaces = fontFaceCss(font, (file) => uris.get(file) ?? '');
    }
    return renderHtml(cv, theme, {
      fontFaces,
      ...(mode === 'standalone' ? { csp: STANDALONE_HTML_CSP } : {}),
    });
  }

  /** The theme font's files for embedding in DOCX, and its metric-compatible system font. */
  private async docxFont(theme: Theme): Promise<{ font?: DocxFontFiles; fallbackFont?: string }> {
    const font = findFont(theme.manifest.font);
    if (!font) return {};
    const read = async (file: string | undefined) => {
      if (file === undefined) return undefined;
      const key = `${font.source}:${file}`;
      const cached = this.fontCache.get(key);
      if (cached) return cached;
      const bytes = new Uint8Array(await readFile(this.fontPath(font, file)));
      this.fontCache.set(key, bytes);
      return bytes;
    };
    const files = {
      bold: await read(font.files.bold),
      italic: await read(font.files.italic),
      boldItalic: await read(font.files.boldItalic),
    };
    return {
      font: {
        regular: (await read(font.files.regular)) ?? new Uint8Array(),
        ...(files.bold ? { bold: files.bold } : {}),
        ...(files.italic ? { italic: files.italic } : {}),
        ...(files.boldItalic ? { boldItalic: files.boldItalic } : {}),
      },
      ...(font.metricCompatibleWith ? { fallbackFont: font.metricCompatibleWith } : {}),
    };
  }

  private fontPath(font: FontFamily, file: string): string {
    return join(font.source === 'user' ? this.userFontsDir : this.fontsDir, file);
  }

  private async dataUri(font: FontFamily, file: string): Promise<string> {
    const key = `${font.source}:${file}`;
    const cached = this.dataUriCache.get(key);
    if (cached) return cached;
    const uri = `data:font/ttf;base64,${(await readFile(this.fontPath(font, file))).toString('base64')}`;
    this.dataUriCache.set(key, uri);
    return uri;
  }

  /** A user font was added or deleted: files cached under its paths may have changed. */
  clearFontCache(): void {
    this.fontCache.clear();
    this.dataUriCache.clear();
  }

  /** Raw PDF for the live preview (no metadata post-processing). */
  async preview(
    doc: CvDocument,
    variant: Variant,
    patch?: ThemePatch,
  ): Promise<{ pdf: Uint8Array<ArrayBuffer>; pageCount: number; cv: ResolvedCv }> {
    const theme = await this.theme(variant.themeId, patch);
    const cv = await this.resolve(doc, variant, theme);
    const pdf = await this.printer.print(await this.html(cv, theme, 'print'));
    const pageCount = (await PDFDocument.load(pdf, { updateMetadata: false })).getPageCount();
    return { pdf, pageCount, cv };
  }

  async build(
    doc: CvDocument,
    variant: Variant,
    format: ExportFormat,
    options: { now?: Date; patch?: ThemePatch } = {},
  ): Promise<BuiltExport> {
    const now = options.now ?? new Date();
    const theme = await this.theme(variant.themeId, options.patch);
    const cv = await this.resolve(doc, variant, theme, now);
    const text = (s: string) => new TextEncoder().encode(s);
    switch (format) {
      case 'pdf': {
        const raw = await this.printer.print(await this.html(cv, theme, 'print'));
        const { bytes, skippedProperties } = await writePdfMetadata(raw, cv.metadata, { now });
        const pageCount = (await PDFDocument.load(bytes, { updateMetadata: false })).getPageCount();
        return { bytes, cv, pageCount, skippedProperties };
      }
      case 'docx': {
        const font = await this.docxFont(theme);
        const bytes = await renderDocx(cv, theme, { deflate: (data) => deflateSync(data), ...font, now });
        return {
          bytes,
          cv,
          pageCount: null,
          skippedProperties: [],
          ...(font.font ? { embeddedFont: theme.manifest.font } : {}),
        };
      }
      case 'html':
        return {
          bytes: text(await this.html(cv, theme, 'standalone')),
          cv,
          pageCount: null,
          skippedProperties: [],
        };
      case 'md':
        return { bytes: text(renderMarkdown(cv)), cv, pageCount: null, skippedProperties: [] };
      case 'txt':
        return { bytes: text(renderPlainText(cv)), cv, pageCount: null, skippedProperties: [] };
      case 'json':
        return {
          bytes: text(`${JSON.stringify(doc, null, 2)}\n`),
          cv,
          pageCount: null,
          skippedProperties: [],
        };
      case 'jsonresume':
        return {
          bytes: text(`${JSON.stringify(toJsonResume(cv), null, 2)}\n`),
          cv,
          pageCount: null,
          skippedProperties: [],
        };
    }
  }

  /** Writes atomically and re-reads the file to verify what actually landed on disk. */
  async writeAndVerify(path: string, built: BuiltExport, format: ExportFormat): Promise<Verification> {
    await atomicWriteFile(path, built.bytes);
    const onDisk = new Uint8Array(await readFile(path));
    if (format === 'pdf') {
      const read = await readPdfMetadata(onDisk);
      const mismatches = verifyPdfMetadata(built.cv.metadata, read);
      return { ok: mismatches.length === 0, mismatches, pdf: read, docx: null };
    }
    if (format === 'docx') {
      const read = await readDocxMetadata(onDisk);
      const mismatches = verifyDocxMetadata(
        built.cv.metadata,
        read,
        built.embeddedFont ? { embeddedFont: built.embeddedFont } : {},
      );
      return { ok: mismatches.length === 0, mismatches, pdf: null, docx: read };
    }
    const same =
      createHash('sha256').update(onDisk).digest('hex') ===
      createHash('sha256').update(built.bytes).digest('hex');
    return {
      ok: same,
      mismatches: same
        ? []
        : [{ field: 'content', expected: 'written bytes', actual: 'different bytes on disk' }],
      pdf: null,
      docx: null,
    };
  }

  extension(format: ExportFormat): string {
    return FORMAT_EXTENSION[format];
  }
}
