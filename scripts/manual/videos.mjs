#!/usr/bin/env node
/**
 * Records the user manual's videos (ADR 0027, 0030, 0033): `npm run manual:videos [-- --only export-pdf] [--lang es]`.
 *
 * 1. Each line a video says (`lines` in shots.mjs) is spoken by Piper into a WAV before the recording starts.
 * 2. Playwright records the flow (WebM); `say(key)` notes when a line starts and waits for it to end.
 * 3. ffmpeg cuts the start-up away, converts to MP4 (H.264, `+faststart`), lays each line on its moment (AAC, mono)
 *    and the same moments become captions: `docs/manual/videos/<lang>-<id>.mp4` and `.vtt`, versioned and bundled.
 *
 * Developer tools only (users need nothing): ffmpeg (`FFMPEG` or the PATH) and Piper (`PIPER_PYTHON`, `PIPER_VOICES`;
 * scripts/manual/voices.mjs). A visible pointer and click marks are drawn for the recording. Re-record only the flows
 * that changed.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { LANGUAGES, launch, locate, ROOT, settle } from './app.mjs';
import { VIDEOS } from './shots.mjs';
import { piperProblem, synthesize } from './voices.mjs';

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
// `--out <dir>` tries a recording without touching the published videos.
const out = resolve(arg('out') ?? join(ROOT, 'docs', 'manual', 'videos'));
mkdirSync(out, { recursive: true });

const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
try {
  execFileSync(FFMPEG, ['-hide_banner', '-version'], { stdio: 'ignore' });
} catch {
  console.error(
    'ffmpeg was not found. Install it (https://ffmpeg.org/download.html) or set FFMPEG to its full path.',
  );
  process.exit(1);
}

const problem = piperProblem();
if (problem) {
  console.error(`Piper is needed for the voice-over: ${problem}`);
  process.exit(1);
}

const FFPROBE = process.env.FFPROBE ?? FFMPEG.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');

/** Length of a recording in seconds. */
function duration(file) {
  return Number(
    execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {
      encoding: 'utf8',
    }).trim(),
  );
}

/** 83.25 → "00:01:23.250" (WebVTT time). */
function vttTime(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor(ms / 60_000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms % 1000, 3)}`;
}

/**
 * The finished video: the recording from `start` seconds on, H.264 with every line laid at its moment (`cues`: seconds
 * from the new start), plus captions with the same moments.
 */
function render(webm, start, cues, mp4, vtt) {
  const inputs = ['-ss', start.toFixed(3), '-i', webm, ...cues.flatMap((c) => ['-i', c.wav])];
  const delays = cues.map((c, i) => {
    const ms = Math.max(0, Math.round(c.at * 1000));
    return `[${String(i + 1)}:a]adelay=${String(ms)}|${String(ms)}[a${String(i)}]`;
  });
  const mix = `${cues.map((_, i) => `[a${String(i)}]`).join('')}amix=inputs=${String(cues.length)}:normalize=0,alimiter=limit=0.89:level=false[voice]`;
  execFileSync(
    FFMPEG,
    [
      '-loglevel',
      'error',
      '-y',
      ...inputs,
      ...(cues.length > 0
        ? ['-filter_complex', [...delays, mix].join(';'), '-map', '0:v', '-map', '[voice]']
        : []),
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '30',
      '-pix_fmt',
      'yuv420p',
      ...(cues.length > 0 ? ['-c:a', 'aac', '-b:a', '64k', '-ac', '1'] : ['-an']),
      '-movflags',
      '+faststart',
      mp4,
    ],
    { stdio: 'inherit' },
  );
  // WebVTT text: & and < are markup there.
  const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const body = cues
    .map((c, i) => `${String(i + 1)}\n${vttTime(c.at)} --> ${vttTime(c.at + c.seconds)}\n${escape(c.text)}\n`)
    .join('\n');
  writeFileSync(vtt, `WEBVTT\n\n${body}`, 'utf8');
}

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
    // The voice first, so the recording never waits for it.
    const voiceDir = mkdtempSync(join(tmpdir(), 'cvb-voice-'));
    const clips = Object.fromEntries(
      Object.entries(video.lines ?? {}).map(([key, texts]) => {
        const text = texts[lang];
        if (!text) throw new Error(`${video.id}: line "${key}" has no ${lang} text.`);
        const wav = join(voiceDir, `${key}.wav`);
        return [key, { text, wav, seconds: synthesize(lang, text, wav) }];
      }),
    );
    const ctx = await launch(lang, { project: video.project !== false, video: dir });
    const { page } = ctx;
    const spoken = [];
    /** Speaks a line (its start is noted against the clock) and waits until it ends. */
    const say = async (key) => {
      const clip = clips[key];
      if (!clip) throw new Error(`${video.id}: no line "${key}".`);
      spoken.push({ ...clip, clock: Date.now() });
      await page.waitForTimeout(Math.round(clip.seconds * 1000) + 300);
    };
    /** Moves the pointer to a control and clicks it (`click: false`: only points, e.g. at a file chooser). */
    const point = async (target, { click = true } = {}) => {
      await pointer(page);
      const el = locate(page, target).first();
      await el.scrollIntoViewIfNeeded({ timeout: 10_000 }).catch((error) => {
        throw new Error(
          `${target}: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`,
        );
      });
      // To the middle of its panel: at an edge it can sit under a pinned bar (the export button), which would
      // take the click.
      await el.evaluate((node) => {
        node.scrollIntoView({ block: 'center', inline: 'nearest' });
      });
      const box = await el.boundingBox();
      if (!box) throw new Error(`Target not visible: ${target}`);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 30 });
      await page.waitForTimeout(350);
      if (click) {
        await page.mouse.down();
        await page.mouse.up();
      }
      await settle(page).catch(() => undefined);
      await page.waitForTimeout(1500);
    };
    try {
      await pointer(page);
      await page.waitForTimeout(800);
      const begin = Date.now();
      await video.script({ page, point, say, exportDir: ctx.exportDir });
      await page.waitForTimeout(1200);
      const recorded = page.video();
      const end = Date.now();
      await ctx.dispose();
      const path = recorded ? await recorded.path() : null;
      if (!path) throw new Error('No recording.');
      // The recording runs in real time from the window's first frame: its start on the clock is its end minus its
      // length. The finished video starts just before the script, with each line at its offset from there.
      const startedAt = end - duration(path) * 1000;
      const start = Math.max(0, (begin - startedAt) / 1000 - 0.3);
      const cues = spoken.map((c) => ({ ...c, at: (c.clock - startedAt) / 1000 - start }));
      render(path, start, cues, join(out, `${lang}-${video.id}.mp4`), join(out, `${lang}-${video.id}.vtt`));
      console.log(`${lang}-${video.id}.mp4 (${String(cues.length)} lines)`);
    } catch (error) {
      failed += 1;
      console.error(`${lang}/${video.id}: ${error instanceof Error ? error.message : String(error)}`);
      await ctx.dispose().catch(() => undefined);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      rmSync(voiceDir, { recursive: true, force: true });
    }
  }
}
process.exit(failed > 0 ? 1 : 0);
