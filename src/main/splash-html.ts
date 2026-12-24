/**
 * The page of the loading screen (ADR 0037): the app's icon and name, a sentence and a moving bar. Pure text, so it
 * can be unit-tested; no scripts and no files of its own — it is shown before anything else is ready.
 */
import type { UiLanguage } from '@shared/preferences';
import iconSvg from '../../build/icon.svg?raw';

export const SPLASH_SIZE = { width: 480, height: 270 } as const;

const OPENING: Record<UiLanguage, string> = {
  en: 'Opening CV Builder…',
  es: 'Abriendo CV Builder…',
  pt: 'Abrindo o CV Builder…',
};

export function splashHtml(language: UiLanguage, dark: boolean): string {
  // The same tokens as global.css; the window follows the app's appearance.
  const c = dark
    ? { bg: '#111114', text: '#f4f4f5', muted: '#a1a1aa', border: '#3f3f46', accent: '#93b4f0' }
    : { bg: '#f7f7f8', text: '#18181b', muted: '#52525b', border: '#d4d4d8', accent: '#1f3a68' };
  const text = OPENING[language];
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<title>CV Builder</title>
<style>
* { box-sizing: border-box; margin: 0; }
body { height: 100vh; display: grid; place-content: center; justify-items: center; overflow: hidden;
  font-family: 'Segoe UI', system-ui, sans-serif; color: ${c.text}; background: ${c.bg};
  border: 1px solid ${c.border}; user-select: none; cursor: default; }
svg { width: 88px; height: 88px; }
h1 { margin-top: 8px; font-size: 24px; font-weight: 600; }
p { margin-top: 4px; font-size: 14px; color: ${c.muted}; }
.bar { width: 240px; height: 4px; margin-top: 20px; border-radius: 2px; overflow: hidden; background: ${c.border}; }
.bar i { display: block; width: 40%; height: 100%; border-radius: 2px; background: ${c.accent};
  animation: slide 1.2s ease-in-out infinite; }
@keyframes slide { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
@media (prefers-reduced-motion: reduce) { .bar i { width: 100%; animation: none; opacity: 0.6; } }
</style>
</head>
<body>
${iconSvg.replace('<svg ', '<svg aria-hidden="true" ')}
<h1>CV Builder</h1>
<p id="splash-text">${text}</p>
<div class="bar" role="progressbar" aria-labelledby="splash-text"><i></i></div>
</body>
</html>`;
}
