import { expect, test, type Page } from '@playwright/test';
import { launchApp, recordExternalLinks, type LaunchedApp } from './helpers/launch';

/** The illustrated user manual in its own window (ADR 0027). */

test.describe.configure({ mode: 'serial' });

let ctx: LaunchedApp;

test.beforeAll(async () => {
  ctx = await launchApp({ seed: null });
});
test.afterAll(async () => {
  await ctx.dispose();
});

const manualWindows = () => ctx.app.windows().filter((w) => w.url().endsWith('#manual'));

async function manualWindow(): Promise<Page> {
  await expect.poll(() => manualWindows().length).toBe(1);
  const found = manualWindows()[0];
  if (!found) throw new Error('No manual window.');
  return found;
}

/** Every picture in the chapter shown has loaded. */
async function picturesLoaded(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const imgs = [...document.querySelectorAll<HTMLImageElement>('#manual-content img')];
    // Pictures load lazily: one far down a long chapter would wait for a scroll that never comes.
    for (const img of imgs) img.loading = 'eager';
    await Promise.all(imgs.map((img) => img.decode().catch(() => undefined)));
    return imgs.filter((img) => img.naturalWidth > 0).length;
  });
}

/** The chapter's video, bundled with the app (ADR 0030): it loads, plays and jumps; null when there is none. */
async function chapterVideo(page: Page) {
  return page.evaluate(async () => {
    const video = document.querySelector<HTMLVideoElement>('#manual-content video');
    if (!video) return null;
    video.muted = true;
    if (video.readyState < 1) {
      await new Promise<void>((resolve, reject) => {
        video.addEventListener(
          'loadedmetadata',
          () => {
            resolve();
          },
          { once: true },
        );
        video.addEventListener(
          'error',
          () => {
            reject(new Error(`video error ${String(video.error?.code)}`));
          },
          {
            once: true,
          },
        );
      });
    }
    await video.play();
    video.pause();
    const target = video.duration / 2;
    const seeked = new Promise<void>((resolve) => {
      video.addEventListener(
        'seeked',
        () => {
          resolve();
        },
        { once: true },
      );
    });
    video.currentTime = target;
    await seeked;
    const labelledBy = video.getAttribute('aria-labelledby');
    const label = labelledBy === null ? null : document.getElementById(labelledBy)?.textContent;
    return { duration: video.duration, at: video.currentTime, src: video.currentSrc, label };
  });
}

test('opens from the welcome screen, in the interface language, with its pictures and only its own bridge', async () => {
  const { window } = ctx;
  await window.getByTestId('ui-language').selectOption('es');
  await window.getByTestId('welcome-manual').click();
  const manual = await manualWindow();
  await expect(manual.getByTestId('manual')).toHaveAttribute('data-language', 'es');
  await expect(manual.locator('.manual__chapter')).toHaveCount(9);
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '01-first-steps');
  await expect(manual.locator('#manual-content h1')).toHaveText('Primeros pasos');
  expect(await picturesLoaded(manual)).toBe(2);
  expect(
    await manual.evaluate(() => ({
      manualApi: Object.keys((window as { manualApi?: object }).manualApi ?? {}).sort(),
      cvApi: 'cvApi' in window,
    })),
  ).toEqual({ manualApi: ['current', 'onShow', 'openExternal'], cvApi: false });
});

test('moves between chapters, searches, and switches language', async () => {
  const manual = await manualWindow();
  await manual.getByTestId('manual-chapter-06-export').click();
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '06-export');
  expect(await picturesLoaded(manual)).toBe(5);
  // One video per section, where the chapter puts it (ADR 0032): making a PDF, a batch, inspecting a file.
  await expect(manual.locator('#manual-content video')).toHaveCount(3);
  await expect(manual.locator('#manual-content figure.manual__video figcaption > span').nth(2)).toHaveText(
    'Video: inspeccionar un archivo exportado',
  );
  // Its first video plays inside the manual, from the app itself, in the manual's language; seeking works.
  const video = await chapterVideo(manual);
  expect(video?.src).toMatch(/es-export-pdf[^/]*\.mp4$/);
  expect(video?.src.startsWith('app://')).toBe(true);
  expect(video?.duration).toBeGreaterThan(5);
  expect(video?.at).toBeGreaterThan(1);
  expect(video?.label).toBe('Video: exportar un PDF, con una propiedad del archivo');
  // The narration as captions: loaded, off at first, turned on with the button (ADR 0033).
  const captions = () =>
    manual.evaluate(async () => {
      const track = document.querySelector<HTMLVideoElement>('#manual-content video')?.textTracks[0];
      for (let i = 0; i < 50 && (track?.cues?.length ?? 0) === 0; i++)
        await new Promise((resolve) => setTimeout(resolve, 100));
      return { mode: track?.mode, cues: track?.cues?.length ?? 0, language: track?.language };
    });
  expect(await captions()).toMatchObject({ mode: 'hidden', language: 'es' });
  expect((await captions()).cues).toBeGreaterThan(3);
  const toggle = manual.getByTestId('manual-captions').first();
  await expect(toggle).toHaveText('Subtítulos');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect((await captions()).mode).toBe('showing');
  // The protocol answers byte ranges: a part (206), the whole file with Accept-Ranges (200), out of range (416).
  const ranges = await manual.evaluate(async (src) => {
    const part = await fetch(src, { headers: { Range: 'bytes=0-9' } });
    const whole = await fetch(src);
    const outside = await fetch(src, { headers: { Range: 'bytes=999999999-' } });
    return {
      part: [
        part.status,
        part.headers.get('content-range'),
        part.headers.get('content-length'),
        (await part.arrayBuffer()).byteLength,
      ],
      whole: [
        whole.status,
        whole.headers.get('accept-ranges'),
        Number(whole.headers.get('content-length')),
        (await whole.arrayBuffer()).byteLength,
      ],
      outside: [outside.status, outside.headers.get('content-range')],
    };
  }, video?.src ?? '');
  const size = ranges.whole[2];
  expect(ranges.part).toEqual([206, `bytes 0-9/${String(size)}`, '10', 10]);
  expect(ranges.whole).toEqual([200, 'bytes', size, size]);
  expect(ranges.outside).toEqual([416, `bytes */${String(size)}`]);
  await manual.getByTestId('manual-next').click();
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '07-data');
  expect(await chapterVideo(manual)).toBeNull();
  await manual.getByTestId('manual-prev').click();
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '06-export');

  await manual.getByTestId('manual-search').fill('lupa');
  await expect(manual.locator('.manual__chapter')).toHaveCount(1);
  await expect(manual.getByTestId('manual-chapter-03-preview')).toBeVisible();
  await manual.getByTestId('manual-search').fill('');

  await manual.getByTestId('manual-lang-pt').click();
  await expect(manual.locator('#manual-content h1')).toHaveText('Exportar');
  await expect(manual.getByTestId('manual-chapter-01-first-steps')).toHaveText('Primeiros passos');
  expect(await picturesLoaded(manual)).toBe(5);
  expect((await chapterVideo(manual))?.src).toMatch(/pt-export-pdf[^/]*\.mp4$/);
  // The captions choice holds in another language, with that language's captions.
  expect(await captions()).toMatchObject({ mode: 'showing', language: 'pt' });
  await expect(manual.getByTestId('manual-captions').first()).toHaveText('Legendas');
  // Remembered on this computer: a reloaded manual opens with captions on.
  await manual.reload();
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '01-first-steps');
  await expect(manual.getByTestId('manual-captions').first()).toHaveAttribute('aria-pressed', 'true');
  expect((await captions()).mode).toBe('showing');
});

test('its https links open in the browser, with either mouse button', async () => {
  const manual = await manualWindow();
  const opened = await recordExternalLinks(ctx.app);
  await manual.getByTestId('manual-chapter-05-themes').click();
  const link = manual.locator('#manual-content a[href^="https://"]').first();
  const href = await link.evaluate((a) => (a as HTMLAnchorElement).href);
  await link.click();
  await expect.poll(opened).toEqual([href]);
  await link.click({ button: 'middle' });
  await expect.poll(opened).toEqual([href, href]);
  expect(manualWindows()).toHaveLength(1);
});

test('hands the browser no address that is not in its pages', async () => {
  // The three windows share one bundle: if it were taken over, a link of the manual must not carry data out.
  const manual = await manualWindow();
  const opened = await recordExternalLinks(ctx.app);
  const inPages = 'https://jsonresume.org/';
  const answers = await manual.evaluate(async (link) => {
    const api = (
      window as unknown as { manualApi: { openExternal(url: string): Promise<{ opened: boolean }> } }
    ).manualApi;
    const results: boolean[] = [];
    for (const url of [
      'https://example.com/?data=1',
      `${link}?data=1`,
      `${link}#data`,
      'mailto:a@example.com',
    ]) {
      window.open(url);
      results.push((await api.openExternal(url)).opened);
    }
    results.push((await api.openExternal(link)).opened);
    return results;
  }, inPages);
  expect(answers).toEqual([false, false, false, false, true]);
  expect(await opened()).toEqual([inPages]);
});

test('Help → User Manual and the Home button reuse the window', async () => {
  const { app, window } = ctx;
  await app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()?.getMenuItemById('app-manual')?.click();
  });
  const manual = await manualWindow();
  // Opened again: back at the start, in the interface language.
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '01-first-steps');
  await expect(manual.getByTestId('manual')).toHaveAttribute('data-language', 'es');
  await window.getByTestId('welcome-empty').click();
  await window.getByTestId('nav-home').click();
  await window.getByTestId('home-manual').click();
  await expect.poll(() => manualWindows().length).toBe(1);
});

test('closes together with the main window', async () => {
  const other = await launchApp({ seed: null });
  try {
    await other.window.getByTestId('welcome-manual').dblclick();
    await expect.poll(() => other.app.windows().filter((w) => w.url().endsWith('#manual')).length).toBe(1);
    const closed = other.app.waitForEvent('close');
    await other.app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible() && !w.webContents.getURL().includes('#'))
        ?.close();
    });
    await closed;
  } finally {
    await other.dispose();
  }
});
