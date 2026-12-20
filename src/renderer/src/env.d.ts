/// <reference types="vite/client" />
import type { CvApi, PreviewApi } from '@shared/api';

declare global {
  interface Window {
    /** The main window's bridge (absent in the preview window). */
    readonly cvApi: CvApi;
    /** The preview window's bridge (ADR 0025; absent in the main window). */
    readonly previewApi?: PreviewApi;
  }
}

export {};
