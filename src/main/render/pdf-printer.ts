import { BrowserWindow } from 'electron';
import { putRenderDocument } from '../app-protocol';
import { secureWebPreferences } from '../security';

/**
 * Prints HTML to PDF with Chromium (`webContents.printToPDF`) in a hidden, sandboxed window
 * without preload. Page size and margins come from the document's CSS (@page).
 * Jobs are serialized: one window, one document at a time.
 */
export class PdfPrinter {
  private window: BrowserWindow | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  private getWindow(): BrowserWindow {
    if (this.window && !this.window.isDestroyed()) return this.window;
    this.window = new BrowserWindow({
      show: false,
      width: 900,
      height: 1200,
      title: 'CV Builder – render',
      // The same baseline as every window (SA-20261223-12), without a preload. JavaScript stays on only so main can
      // await document.fonts.ready; the page's CSP forbids every script.
      webPreferences: { ...secureWebPreferences(), spellcheck: false, backgroundThrottling: false },
    });
    return this.window;
  }

  print(html: string): Promise<Uint8Array<ArrayBuffer>> {
    const job = this.queue.then(() => this.printNow(html));
    this.queue = job.catch(() => undefined);
    return job;
  }

  private async printNow(html: string): Promise<Uint8Array<ArrayBuffer>> {
    const win = this.getWindow();
    const doc = putRenderDocument(html);
    try {
      await win.loadURL(doc.url);
      await win.webContents.executeJavaScript('document.fonts.ready.then(() => true)');
      const pdf = await win.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
        generateTaggedPDF: true,
        generateDocumentOutline: true,
      });
      return Uint8Array.from(pdf);
    } finally {
      doc.release();
    }
  }

  dispose(): void {
    if (this.window && !this.window.isDestroyed()) this.window.destroy();
    this.window = null;
  }
}
