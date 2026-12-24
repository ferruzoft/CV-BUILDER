#!/usr/bin/env node
/**
 * Generates the user manual's pictures (ADR 0027): `npm run manual:shots [-- --only editor,home] [--lang es]`.
 * Needs a current build (`npm run build`). Writes `docs/manual/images/<lang>/<id>.webp`, or `<dir>/<lang>/<id>.webp`
 * with `--out <dir>`, to compare before replacing the ones that really changed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { LANGUAGES, launch, locate, ROOT, settle } from './app.mjs';
import { SHOTS } from './shots.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const only = arg('only')?.split(',');
const known = new Set(SHOTS.map((s) => s.id));
const unknown = (only ?? []).filter((id) => !known.has(id));
if (unknown.length > 0) {
  console.error(`Unknown id: ${unknown.join(', ')}`);
  process.exit(1);
}
const out = resolve(arg('out') ?? join(ROOT, 'docs', 'manual', 'images'));
const langs = arg('lang')?.split(',') ?? LANGUAGES;
const QUALITY = 0.8;
const COLOR = '#d62839';

/** Draws numbered frames and arrows over the real elements (removed after the shot). */
async function annotate(page, annotations) {
  // Scroll the last target first, so the first ones (usually small controls) end in view; then measure what is
  // really visible — the window and every scrolling panel clip it.
  for (const a of [...annotations].reverse()) await locate(page, a.target).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const boxes = [];
  for (const a of annotations) {
    const box = await locate(page, a.target)
      .first()
      .evaluate((el) => {
        const r = el.getBoundingClientRect();
        let [left, top, right, bottom] = [r.left, r.top, r.right, r.bottom];
        for (let p = el.parentElement; p; p = p.parentElement) {
          const style = getComputedStyle(p);
          if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
          const c = p.getBoundingClientRect();
          [left, top, right, bottom] = [
            Math.max(left, c.left),
            Math.max(top, c.top),
            Math.min(right, c.right),
            Math.min(bottom, c.bottom),
          ];
        }
        [left, top] = [Math.max(left, 6), Math.max(top, 6)];
        [right, bottom] = [Math.min(right, innerWidth - 6), Math.min(bottom, innerHeight - 6)];
        return { x: left, y: top, width: right - left, height: bottom - top, full: r.height };
      });
    // Hidden by a panel, or mostly cut off: the picture would point at nothing.
    if (box.width < 8 || box.height < Math.min(box.full * 0.5, 24)) {
      throw new Error(`Target not visible once all are in view: ${a.target}`);
    }
    boxes.push({ ...a, box });
  }
  await page.evaluate(
    ({ items, color }) => {
      const layer = document.createElement('div');
      layer.id = 'manual-overlay';
      // A popover in the top layer, so the marks are drawn above an open modal dialog too (z-index cannot).
      layer.popover = 'manual';
      Object.assign(layer.style, {
        position: 'fixed',
        inset: '0',
        width: '100vw',
        height: '100vh',
        margin: '0',
        padding: '0',
        border: 'none',
        background: 'transparent',
        overflow: 'visible',
        pointerEvents: 'none',
        zIndex: '2147483647',
      });
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', String(innerWidth));
      svg.setAttribute('height', String(innerHeight));
      Object.assign(svg.style, { position: 'absolute', inset: '0' });
      const defs = document.createElementNS(svg.namespaceURI, 'defs');
      const marker = document.createElementNS(svg.namespaceURI, 'marker');
      marker.setAttribute('id', 'manual-head');
      for (const [k, v] of Object.entries({
        markerWidth: '10',
        markerHeight: '10',
        refX: '8',
        refY: '5',
        orient: 'auto',
      }))
        marker.setAttribute(k, v);
      const head = document.createElementNS(svg.namespaceURI, 'path');
      head.setAttribute('d', 'M0 0L10 5L0 10z');
      head.setAttribute('fill', color);
      marker.appendChild(head);
      defs.appendChild(marker);
      svg.appendChild(defs);
      layer.appendChild(svg);
      let n = 0;
      for (const { kind, box, from } of items) {
        if (kind === 'frame') {
          n += 1;
          const pad = 4;
          const frame = document.createElement('div');
          Object.assign(frame.style, {
            position: 'absolute',
            left: `${box.x - pad}px`,
            top: `${box.y - pad}px`,
            width: `${box.width + pad * 2}px`,
            height: `${box.height + pad * 2}px`,
            border: `3px solid ${color}`,
            borderRadius: '8px',
            boxShadow: '0 0 0 2px rgba(255,255,255,.85)',
          });
          const badge = document.createElement('div');
          badge.textContent = String(n);
          Object.assign(badge.style, {
            position: 'absolute',
            // On the right for a wide frame with text beside or above its other corner.
            left: `${from === 'right' ? box.x + box.width + pad - 12 : Math.max(2, box.x - pad - 14)}px`,
            top: `${Math.max(2, box.y - pad - 14)}px`,
            width: '26px',
            height: '26px',
            borderRadius: '50%',
            background: color,
            color: '#fff',
            font: '700 15px/26px system-ui, sans-serif',
            textAlign: 'center',
            boxShadow: '0 0 0 2px #fff',
          });
          layer.append(frame, badge);
        } else {
          const cx = box.x + box.width / 2;
          const cy = box.y + box.height / 2;
          const length = 70;
          const [x2, y2] =
            from === 'left'
              ? [box.x - 6, cy]
              : from === 'above'
                ? [cx, box.y - 6]
                : from === 'below'
                  ? [cx, box.y + box.height + 6]
                  : [box.x + box.width + 6, cy];
          const [x1, y1] =
            from === 'left'
              ? [x2 - length, y2]
              : from === 'above'
                ? [x2, y2 - length]
                : from === 'below'
                  ? [x2, y2 + length]
                  : [x2 + length, y2];
          const line = document.createElementNS(svg.namespaceURI, 'line');
          for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) line.setAttribute(k, String(v));
          line.setAttribute('stroke', color);
          line.setAttribute('stroke-width', '5');
          line.setAttribute('stroke-linecap', 'round');
          line.setAttribute('marker-end', 'url(#manual-head)');
          svg.appendChild(line);
        }
      }
      document.body.appendChild(layer);
      layer.showPopover();
    },
    { items: boxes, color: COLOR },
  );
}

async function webp(page) {
  const png = await page.screenshot();
  const data = await page.evaluate(
    async ({ b64, quality }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      return canvas.toDataURL('image/webp', quality).split(',')[1];
    },
    { b64: png.toString('base64'), quality: QUALITY },
  );
  return Buffer.from(data, 'base64');
}

let failed = 0;
for (const lang of langs) {
  const dir = join(out, lang);
  mkdirSync(dir, { recursive: true });
  for (const shot of SHOTS.filter((s) => !only || only.includes(s.id))) {
    const ctx = await launch(lang, { project: shot.project !== false, mistakes: shot.mistakes });
    try {
      await shot.steps({ page: ctx.page, lang, exportDir: ctx.exportDir });
      await settle(ctx.page);
      await annotate(ctx.page, shot.annotate);
      const bytes = await webp(ctx.page);
      writeFileSync(join(dir, `${shot.id}.webp`), bytes);
      console.log(`${lang}/${shot.id}.webp  ${Math.round(bytes.length / 1024)} KB`);
    } catch (error) {
      failed += 1;
      console.error(`${lang}/${shot.id}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      await ctx.dispose();
    }
  }
}
process.exit(failed > 0 ? 1 : 0);
