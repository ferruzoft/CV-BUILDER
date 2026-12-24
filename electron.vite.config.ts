import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { PRODUCTION_META_CSP } from './src/shared/csp';

/**
 * Injects the strict Content-Security-Policy <meta> only in production builds.
 * In development the policy is sent as a response header by the main process
 * (with the relaxations Vite HMR needs). See docs/adr/0005-electron-security-baseline.md.
 */
function cspMetaPlugin(): Plugin {
  return {
    name: 'cv-builder:csp-meta',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<!-- CSP -->',
        `<meta http-equiv="Content-Security-Policy" content="${PRODUCTION_META_CSP}" />`,
      );
    },
  };
}

const alias = {
  '@core': resolve(__dirname, 'src/core'),
  '@shared': resolve(__dirname, 'src/shared'),
};

export default defineConfig(({ mode }) => ({
  main: {
    resolve: { alias },
    // `npm run dist:*` builds with `--mode release`: the CV_BUILDER_E2E_* test hooks are off there (src/main/test-hooks.ts).
    define: { __CV_TEST_HOOKS__: JSON.stringify(mode !== 'release') },
    build: {
      outDir: 'out/main',
      // Bundle docx, pdf-lib, jszip and zod into the main bundle (only the code used): the packaged app
      // then ships no node_modules at all (ADR 0015). Electron and Node built-ins stay external.
      externalizeDeps: false,
    },
  },
  preload: {
    resolve: { alias },
    build: {
      outDir: 'out/preload',
      // Sandboxed preloads cannot `require` from node_modules: bundle everything.
      externalizeDeps: false,
      // The main window's bridge, and the preview window's minimal one (ADR 0025).
      rolldownOptions: {
        input: {
          index: resolve(__dirname, 'src/preload/index.ts'),
          preview: resolve(__dirname, 'src/preload/preview.ts'),
          manual: resolve(__dirname, 'src/preload/manual.ts'),
        },
      },
    },
  },
  renderer: {
    root: 'src/renderer',
    resolve: {
      alias: { ...alias, '@renderer': resolve(__dirname, 'src/renderer/src') },
    },
    plugins: [react(), cspMetaPlugin()],
    build: {
      outDir: 'out/renderer',
      rolldownOptions: {
        input: { index: resolve(__dirname, 'src/renderer/index.html') },
      },
    },
  },
}));
