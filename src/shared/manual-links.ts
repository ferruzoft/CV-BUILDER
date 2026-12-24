import { externalUrl } from './url-policy';

/**
 * Every web address written in the user manual (docs/manual/<en|es|pt>). The manual window can open these and no
 * other: all windows share one bundle, so a page that was taken over could otherwise put the CV in an address
 * (SA-20261223-13). `tests/unit/manual.test.ts` fails when a page and this list differ.
 */
export const MANUAL_LINKS: readonly string[] = [
  'https://docs.appimage.org/user-guide/troubleshooting/fuse.html',
  'https://fonts.google.com',
  'https://fonts.google.com/icons',
  'https://icons.getbootstrap.com',
  'https://jsonresume.org',
  'https://phosphoricons.com',
  'https://tabler.io/icons',
  'https://www.fontsquirrel.com',
  'https://www.theleagueofmoveabletype.com',
];

const allowed = new Set(MANUAL_LINKS.map((link) => externalUrl(link)));

/** The address to open for a link of the manual, or null when it is not, whole, one of the manual's own. */
export function manualLink(url: string): string | null {
  const href = externalUrl(url);
  return href !== null && allowed.has(href) ? href : null;
}
