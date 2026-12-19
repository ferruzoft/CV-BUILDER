/**
 * pdf.js in the renderer, used for the live preview (and the parser view in Phase 5).
 * The worker is bundled and served from app:// (CSP worker-src 'self'); pdf.js 6 never uses eval.
 */
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Loads a PDF; call `destroy()` when done to free the worker resources. */
export async function loadPdf(
  data: Uint8Array,
): Promise<{ pdf: PDFDocumentProxy; destroy: () => Promise<void> }> {
  const task = getDocument({ data, useSystemFonts: false });
  return { pdf: await task.promise, destroy: () => task.destroy() };
}

/** Renders every page into a new canvas of the given CSS width (sharp on HiDPI screens). */
export async function renderPages(pdf: PDFDocumentProxy, cssWidth: number): Promise<HTMLCanvasElement[]> {
  const canvases: HTMLCanvasElement[] = [];
  const ratio = window.devicePixelRatio || 1;
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: (cssWidth / base.width) * ratio });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${Math.floor((viewport.height / viewport.width) * cssWidth)}px`;
    canvas.className = 'preview__page';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.dataset.page = String(n);
    const context = canvas.getContext('2d');
    if (!context) continue;
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    canvases.push(canvas);
  }
  return canvases;
}

/**
 * Text of every page in content order, as a parser (or an ATS) reads it: one line per text line,
 * pages separated by a blank line. Takes a copy of the bytes (the worker transfers the buffer).
 */
export async function extractText(data: Uint8Array): Promise<string[]> {
  const { pdf, destroy } = await loadPdf(data.slice());
  try {
    const pages: string[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const content = await (await pdf.getPage(n)).getTextContent();
      let text = '';
      for (const item of content.items) {
        if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '');
      }
      pages.push(text.trim());
    }
    return pages;
  } finally {
    await destroy();
  }
}
