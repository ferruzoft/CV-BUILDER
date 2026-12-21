/// <reference types="vite/client" />
import type { CvApi, ManualApi, PreviewApi } from '@shared/api';

declare global {
  interface ImportMetaEnv {
    /**
     * Where the manual's videos are published (a GitHub release's download URL), set at build time in the
     * git-ignored `.env.local` when `docs/manual/videos.json` has no `baseUrl` (ADR 0027): the repository's address
     * can contain words of the owner's private data, which no versioned file may hold.
     */
    readonly RENDERER_VITE_MANUAL_VIDEOS_URL?: string;
  }

  interface Window {
    /** The main window's bridge (absent in the preview window). */
    readonly cvApi: CvApi;
    /** The preview window's bridge (ADR 0025; absent in the main window). */
    readonly previewApi?: PreviewApi;
    /** The manual window's bridge (ADR 0027; absent elsewhere). */
    readonly manualApi?: ManualApi;
  }
}

export {};
