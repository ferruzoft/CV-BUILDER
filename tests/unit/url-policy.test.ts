import { describe, expect, it } from 'vitest';
import { manualLink } from '@shared/manual-links';
import { APP_ORIGIN, externalUrl, isAllowedExternalUrl, isAppUrl, isDevServerUrl } from '@shared/url-policy';

describe('isAllowedExternalUrl', () => {
  it.each(['https://example.com', 'https://example.com/path?q=1#x', 'mailto:someone@example.com'])(
    'allows %s',
    (url) => {
      expect(isAllowedExternalUrl(url)).toBe(true);
    },
  );

  it.each([
    'http://example.com',
    'file:///C:/Windows/System32/calc.exe',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'smb://server/share',
    'ms-settings:privacy',
    'https://user:pass@example.com',
    'mailto:',
    'mailto:someone@example.com?attach=C:/Users/x/file.txt',
    'mailto:someone@example.com?subject=x',
    'mailto:a b@example.com',
    'mailto:one@example.com,two@example.com',
    'not a url',
    '',
  ])('rejects %s', (url) => {
    expect(isAllowedExternalUrl(url)).toBe(false);
  });

  it('hands the OS the parsed, normalized address, not the string it was given (SA-20261223-13)', () => {
    expect(externalUrl(' https://EXAMPLE.com/a b ')).toBe('https://example.com/a%20b');
    expect(externalUrl('mailto:someone@example.com')).toBe('mailto:someone@example.com');
    expect(externalUrl('javascript:alert(1)')).toBeNull();
  });
});

describe('isDevServerUrl (SA-20261223-17)', () => {
  const dev = 'http://localhost:5173';
  it.each(['http://localhost:5173/src/main.tsx', 'ws://localhost:5173/', 'http://localhost:5173'])(
    'accepts %s',
    (url) => {
      expect(isDevServerUrl(url, dev)).toBe(true);
    },
  );
  it.each([
    'http://localhost:5173.evil.example/x',
    'http://localhost:51730/',
    'https://localhost:5173/',
    'nonsense',
  ])('rejects %s', (url) => {
    expect(isDevServerUrl(url, dev)).toBe(false);
  });
});

describe('isAppUrl', () => {
  it('accepts the packaged app origin', () => {
    expect(isAppUrl(`${APP_ORIGIN}/index.html`)).toBe(true);
  });

  it('rejects other hosts on the app scheme', () => {
    expect(isAppUrl('app://evil/index.html')).toBe(false);
  });

  it('accepts the dev server only when provided', () => {
    expect(isAppUrl('http://localhost:5173/', 'http://localhost:5173')).toBe(true);
    expect(isAppUrl('http://localhost:5173/')).toBe(false);
    expect(isAppUrl('http://localhost:5174/', 'http://localhost:5173')).toBe(false);
  });

  it('rejects remote and file URLs', () => {
    expect(isAppUrl('https://example.com')).toBe(false);
    expect(isAppUrl('file:///etc/passwd')).toBe(false);
  });
});

describe('manualLink', () => {
  it('gives the address of a link of the manual, as the browser writes it', () => {
    expect(manualLink('https://jsonresume.org')).toBe('https://jsonresume.org/');
    expect(manualLink('https://jsonresume.org/')).toBe('https://jsonresume.org/');
    expect(manualLink('https://tabler.io/icons')).toBe('https://tabler.io/icons');
  });

  it.each([
    'https://example.com/',
    'https://jsonresume.org/?data=1',
    'https://jsonresume.org/#data',
    'https://jsonresume.org/data',
    'https://data.jsonresume.org/',
    'https://jsonresume.org:8443/',
    'https://data@jsonresume.org/',
    'http://jsonresume.org/',
    'mailto:someone@example.com',
    '',
  ])('refuses %s', (url) => {
    expect(manualLink(url)).toBeNull();
  });
});
