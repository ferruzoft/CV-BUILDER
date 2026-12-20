#!/usr/bin/env node
/**
 * Records the user manual's videos (ADR 0027, D20): `npm run manual:videos [-- --only export-pdf] [--lang es]`.
 * Writes `release/manual/<lang>-<id>.webm` (git-ignored): they are published as assets of a GitHub release,
 * never committed or shipped. A visible pointer and click marks are drawn for the recording.
 */
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { LANGUAGES, launch, locate, ROOT, settle } from './app.mjs';
import { VIDEOS } from './shots.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const only = arg('only')?.split(',');
const known = new Set(VIDEOS.map((s) => s.id));
const unknown = (only ?? []).filter((id) => !known.has(id));
if (unknown.length > 0) {
  console.error(`Unknown id: ${unknown.join(', ')}`);
  process.exit(1);
}
const langs = arg('lang')?.split(',') ?? LANGUAGES;
const out = join(ROOT, 'release', 'manual');
mkdirSync(out, { recursive: true });

async function pointer(page) {
  await page.evaluate(() => {
    if (document.getElementById('manual-pointer')) return;
    const dot = document.createElement('div');
    dot.id = 'manual-pointer';
    Object.assign(dot.style, {
      position: 'fixed',
      width: '22px',
      height: '22px',
      borderRadius: '50%',
      left: '-40px',
      top: '-40px',
      background: 'rgba(214,40,57,.3)',
      border: '2px solid #d62839',
      transform: 'translate(-50%,-50%)',
      pointerEvents: 'none',
      zIndex: '2147483647',
      transition: 'box-shadow .2s',
    });
    document.body.appendChild(dot);
    addEventListener(
      'mousemove',
      (e) => {
        dot.style.left = `${e.clientX}px`;
        dot.style.top = `${e.clientY}px`;
      },
      true,
    );
    addEventListener(
      'mousedown',
      () => {
        dot.style.boxShadow = '0 0 0 12px rgba(214,40,57,.25)';
      },
      true,
    );
    addEventListener(
      'mouseup',
      () => {
        setTimeout(() => {
          dot.style.boxShadow = 'none';
        }, 250);
      },
      true,
    );
  });
}

let failed = 0;
for (const lang of langs) {
  for (const video of VIDEOS.filter((v) => !only || only.includes(v.id))) {
    const dir = join(out, `.${lang}-${video.id}`);
    const ctx = await launch(lang, { project: video.project !== false, video: dir });
    const { page } = ctx;
    const point = async (target) => {
      await pointer(page);
      const el = locate(page, target).first();
      await el.scrollIntoViewIfNeeded();
      const box = await el.boundingBox();
      if (!box) throw new Error(`Target not visible: ${target}`);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 30 });
      await page.waitForTimeout(350);
      await page.mouse.down();
      await page.mouse.up();
      await settle(page).catch(() => undefined);
      await page.waitForTimeout(1500);
    };
    try {
      await pointer(page);
      await page.waitForTimeout(800);
      await video.script({ page, point });
      await page.waitForTimeout(1000);
      const recorded = page.video();
      await ctx.dispose();
      const path = recorded ? await recorded.path() : null;
      if (path) renameSync(path, join(out, `${lang}-${video.id}.webm`));
      console.log(`${lang}-${video.id}.webm`);
    } catch (error) {
      failed += 1;
      console.error(`${lang}/${video.id}: ${error instanceof Error ? error.message : String(error)}`);
      await ctx.dispose().catch(() => undefined);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}
process.exit(failed > 0 ? 1 : 0);
