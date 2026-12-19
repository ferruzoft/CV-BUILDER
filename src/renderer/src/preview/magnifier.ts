/**
 * Magnifier ("lupa") for the preview pages: a loupe centred on the pointer that shows the page under it
 * enlarged. The enlarged image comes from a sharper copy of the pages drawn at LENS_SCALE × the shown
 * size (made on the first hover after each redraw), so text stays crisp instead of being upscaled.
 */

export const LENS_SCALE = 2.5;
/** Loupe size in CSS pixels. */
export const LENS_WIDTH = 260;
export const LENS_HEIGHT = 180;

export interface LensPosition {
  /** Pointer position in the viewport (CSS px). */
  clientX: number;
  clientY: number;
  /** Pointer position on the page, 0–1. */
  rx: number;
  ry: number;
}

/** Copies the region of `source` around (rx, ry) 1:1 into the lens canvas. */
export function drawLens(lens: HTMLCanvasElement, source: HTMLCanvasElement, at: LensPosition): void {
  const ratio = window.devicePixelRatio || 1;
  const w = Math.round(LENS_WIDTH * ratio);
  const h = Math.round(LENS_HEIGHT * ratio);
  if (lens.width !== w || lens.height !== h) {
    lens.width = w;
    lens.height = h;
  }
  const context = lens.getContext('2d');
  if (!context) return;
  const sx = at.rx * source.width - w / 2;
  const sy = at.ry * source.height - h / 2;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, w, h);
  context.drawImage(source, sx, sy, w, h, 0, 0, w, h);
}

/** Top-left corner of the loupe so that it is centred on the pointer and stays inside the window. */
export function lensOrigin(at: LensPosition): { left: number; top: number } {
  const left = Math.min(Math.max(at.clientX - LENS_WIDTH / 2, 4), window.innerWidth - LENS_WIDTH - 4);
  const top = Math.min(Math.max(at.clientY - LENS_HEIGHT / 2, 4), window.innerHeight - LENS_HEIGHT - 4);
  return { left, top };
}

const LENS_KEY = 'cv-builder.previewLens';

export function loadLensEnabled(): boolean {
  return window.localStorage.getItem(LENS_KEY) !== 'off';
}

export function saveLensEnabled(on: boolean): void {
  window.localStorage.setItem(LENS_KEY, on ? 'on' : 'off');
}
