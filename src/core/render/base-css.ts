/**
 * Structural CSS shared by every theme: page setup (@page), layout primitives, pagination
 * rules and token variables. Themes only add their look in their own stylesheet.
 */
import { findFont } from '../themes/fonts';
import type { ThemeManifest } from '../themes/manifest';
import type { PageSize } from '../variants/schema';

export const PAGE_DIMENSIONS_MM: Record<PageSize, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
};

export function tokenCss(theme: ThemeManifest): string {
  const t = theme.tokens;
  const c = t.colors;
  const vars: Record<string, string> = {
    '--cv-font': `"${theme.font}", ${findFont(theme.font)?.category === 'serif' ? 'Georgia, serif' : 'Arial, Helvetica, sans-serif'}`,
    '--cv-size': `${t.fontSize}pt`,
    '--cv-line': String(t.lineHeight),
    '--cv-text': c.text,
    '--cv-muted': c.muted,
    '--cv-accent': c.accent,
    '--cv-heading': c.heading,
    '--cv-rule': c.rule,
    '--cv-link': c.link,
    '--cv-star': c.star,
    '--cv-star-empty': c.starEmpty,
    '--cv-sidebar-bg': c.sidebarBackground ?? 'transparent',
    '--cv-sidebar-text': c.sidebarText ?? c.text,
    '--cv-sidebar-accent': c.sidebarAccent ?? c.accent,
    '--cv-banner-bg': c.bannerBackground ?? 'transparent',
    '--cv-banner-text': c.bannerText ?? c.text,
    '--cv-banner-accent': c.bannerAccent ?? c.accent,
    '--cv-margin-top': `${t.margins.top}mm`,
    '--cv-margin-right': `${t.margins.right}mm`,
    '--cv-margin-bottom': `${t.margins.bottom}mm`,
    '--cv-margin-left': `${t.margins.left}mm`,
    '--cv-sidebar-width': `${t.sidebarWidth ?? 70}mm`,
  };
  return `:root{${Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(';')}}`;
}

export function pageCss(theme: ThemeManifest, pageSize: PageSize): string {
  const m = theme.tokens.margins;
  return `@page{size:${pageSize};margin:${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm;}`;
}

export const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:var(--cv-font);font-size:var(--cv-size);line-height:var(--cv-line);color:var(--cv-text);
  -webkit-font-smoothing:antialiased;font-kerning:normal;hyphens:manual}
h1,h2,h3,p,ul{margin:0}
ul{padding:0}
a{color:var(--cv-link)}
.cv-defs{display:block;width:0;height:0;overflow:hidden}
.cv-section{margin-top:9pt}
.cv-section__title{font-size:1.1em;color:var(--cv-heading)}
.cv-headings-upper .cv-section__title{text-transform:uppercase}
.cv-headings-rule .cv-section__title{border-bottom:1px solid var(--cv-rule);padding-bottom:1.5pt;margin-bottom:4pt}
.cv-keep-headings .cv-section__title{break-after:avoid;page-break-after:avoid}
/* Page breaks: an entry may continue on the next page between bullets, but its heading lines are never
   left alone at the bottom of a page and no single bullet/line is split. */
.cv-avoid-breaks .cv-entry__head,.cv-avoid-breaks .cv-entry__title,.cv-avoid-breaks .cv-entry--compact{break-after:avoid;page-break-after:avoid}
.cv-avoid-breaks .cv-entry__head,.cv-avoid-breaks li,.cv-avoid-breaks .cv-levels__row,.cv-avoid-breaks .cv-entry__tags,.cv-avoid-breaks .cv-entry--compact{break-inside:avoid;page-break-inside:avoid}
.cv-entry{margin-top:5pt}
.cv-entry__head{display:flex;justify-content:space-between;gap:8pt;align-items:baseline}
.cv-entry__dates{white-space:nowrap;color:var(--cv-muted)}
.cv-entry__loc{color:var(--cv-muted)}
.cv-entry__bullets,.cv-list{list-style:none;margin:1pt 0 0}
/* Hanging indent WITHOUT positioning: positioned boxes are painted after normal flow, which would
   move every bullet to the end of the PDF content stream and scramble the ATS reading order. */
.cv-entry__bullets li,.cv-list li{padding-left:12pt;text-indent:-9pt}
.cv-entry__bullets li::before,.cv-list li::before{content:"\\2022";display:inline-block;width:9pt;text-indent:0;padding-left:0}
.cv-entry__tags,.cv-entry__detail{font-size:.85em}
.cv-contact__item{white-space:nowrap}
.cv-footnote{font-size:.85em;color:var(--cv-muted);margin-top:2pt}
.cv-grid{list-style:none;display:grid;grid-template-columns:1fr 1fr;column-gap:24pt;row-gap:1pt}
.cv-grid li{display:flex;justify-content:space-between;align-items:center;gap:6pt}
.cv-stacked{list-style:none}
.cv-stacked li{margin-bottom:3pt}
.cv-stacked .cv-rating{display:block}
.cv-rating{display:inline-flex;align-items:center;vertical-align:middle}
.cv-rating svg{display:block}
.cv-layout{display:block}
.cv-layout--sidebar-left,.cv-layout--sidebar-right{display:grid;column-gap:8mm}
.cv-layout--sidebar-left{grid-template-columns:var(--cv-sidebar-width) 1fr}
.cv-layout--sidebar-right{grid-template-columns:1fr var(--cv-sidebar-width)}
@media screen{
  html{background:#e6e6ea}
  body{padding:24px 0}
  .cv-sheet{background:#fff;margin:0 auto;box-shadow:0 1px 6px rgba(0,0,0,.25);
    padding:var(--cv-margin-top) var(--cv-margin-right) var(--cv-margin-bottom) var(--cv-margin-left)}
}
`;
