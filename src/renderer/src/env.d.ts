/// <reference types="vite/client" />
import type { CvApi } from '@shared/api';

declare global {
  interface Window {
    readonly cvApi: CvApi;
  }
}

export {};
