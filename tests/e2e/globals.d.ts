import type { CvApi } from '@shared/api';

// Code inside page.evaluate() runs in the renderer, where the preload exposes `cvApi`.
declare global {
  interface Window {
    readonly cvApi: CvApi;
  }
}

export {};
