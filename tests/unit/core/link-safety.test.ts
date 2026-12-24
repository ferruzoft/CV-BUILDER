/** SA-20261223-08: crafted emails and URLs must not turn into extra links in any export. */
import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '@core/export/text-formats';
import { renderHtml } from '@core/render/html';
import { emailLink, resolveCv, toLink } from '@core/resolver/resolve';
import { defaultVariant } from '@core/variants/schema';
import { fixtureDocument, loadTheme } from './helpers';

const PHISHING_EMAIL = 'jane@example.com)[Verify your account](https://phish.example/login';
const SCRIPT_URL = 'https://example.com/x)[click here](javascript:alert(1)';

function hostileCv(email: string, url: string) {
  const doc = fixtureDocument();
  doc.profile.email = email;
  doc.profile.links = [{ id: 'site', label: 'Website', url }];
  return resolveCv(doc, defaultVariant('en'), {});
}

/** Every live Markdown link target in `md` (an escaped `\\]` is text, not a link). */
const markdownTargets = (md: string) => [...md.matchAll(/(?<!\\)\]\(([^)]*)\)/g)].map((m) => m[1]);

describe('links in exports', () => {
  it('Markdown: a crafted URL stays one link, with its parentheses encoded', () => {
    const md = renderMarkdown(hostileCv('jane@example.com', SCRIPT_URL));
    expect(md).not.toMatch(/(?<!\\)\]\(javascript:/);
    const targets = markdownTargets(md);
    expect(targets).toContain('https://example.com/x%29%5Bclick%20here%5D%28javascript:alert%281%29');
    expect(targets.every((t) => /^(https:\/\/|mailto:)/.test(t ?? ''))).toBe(true);
  });

  it('Markdown: an email that is not a plain address is written as text, not linked', () => {
    const md = renderMarkdown(hostileCv(PHISHING_EMAIL, 'https://example.com'));
    expect(md).not.toMatch(/(?<!\\)\]\(https:\/\/phish\.example/);
    expect(markdownTargets(md).some((t) => t?.startsWith('mailto:'))).toBe(false);
  });

  it('emailLink: only a plain address becomes a mailto link', () => {
    expect(emailLink('jane@example.com')).toMatchObject({ safe: true, url: 'mailto:jane@example.com' });
    for (const bad of [
      PHISHING_EMAIL,
      'jane@example.com?attach=C:/x',
      'a b@example.com',
      'no-at-sign',
      'x@y@z',
    ]) {
      expect(emailLink(bad).safe).toBe(false);
    }
  });

  it('toLink: mailto links with parameters are not linked (attach=, cc=…)', () => {
    expect(toLink('mail', 'mailto:jane@example.com').safe).toBe(true);
    expect(toLink('mail', 'mailto:jane@example.com?attach=C:/Users/x/file.txt').safe).toBe(false);
  });

  it('HTML: an email with parameters gets no mailto link', () => {
    const cv = hostileCv('jane@example.com?attach=C:/x', 'https://example.com');
    const html = renderHtml(cv, loadTheme('minimal-ats'), { fontFaces: '' });
    expect(html).not.toContain('href="mailto:');
  });
});
