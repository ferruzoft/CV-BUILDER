/**
 * WCAG 2.x contrast. Used by the theme editor to warn about unreadable color pairs and, for
 * ATS safety, to make sure no text color is (nearly) equal to its background: the generator must
 * never produce hidden text (keyword stuffing).
 */
import type { ColorKey, ThemeManifest } from './manifest';

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function parseHex(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex.trim());
  if (!m?.[1]) return null;
  const short = m[1];
  const h = short.length === 3 ? short.replace(/./g, (c) => c + c) : short;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map(channel) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export interface ContrastIssue {
  foreground: ColorKey;
  background: 'page' | ColorKey;
  ratio: number;
  /** `hidden`: practically invisible (ratio < 1.5) — never acceptable in a CV. */
  severity: 'hidden' | 'low';
}

const PAGE = '#ffffff';

/** Text/background pairs a theme actually uses, with the minimum ratio expected for each. */
export function themeContrastIssues(manifest: ThemeManifest): ContrastIssue[] {
  const c = manifest.tokens.colors;
  const pairs: [ColorKey, 'page' | ColorKey, number][] = [
    ['text', 'page', 4.5],
    ['muted', 'page', 4.5],
    ['heading', 'page', 3],
    ['accent', 'page', 3],
    ['link', 'page', 4.5],
  ];
  const sidebar = manifest.layout === 'sidebar-left' || manifest.layout === 'sidebar-right';
  if (sidebar && c.sidebarBackground) {
    pairs.push(['sidebarText', 'sidebarBackground', 4.5], ['sidebarAccent', 'sidebarBackground', 3]);
  }
  if (manifest.layout === 'banner-header' && c.bannerBackground) {
    pairs.push(['bannerText', 'bannerBackground', 4.5], ['bannerAccent', 'bannerBackground', 3]);
  }
  const issues: ContrastIssue[] = [];
  for (const [fg, bg, min] of pairs) {
    const fgColor = c[fg];
    const bgColor = bg === 'page' ? PAGE : c[bg];
    if (fgColor === undefined || bgColor === undefined) continue;
    const ratio = Math.round(contrastRatio(fgColor, bgColor) * 100) / 100;
    if (ratio < 1.5) issues.push({ foreground: fg, background: bg, ratio, severity: 'hidden' });
    else if (ratio < min) issues.push({ foreground: fg, background: bg, ratio, severity: 'low' });
  }
  return issues;
}
