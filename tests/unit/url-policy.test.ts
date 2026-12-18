import { describe, expect, it } from 'vitest';
import { APP_ORIGIN, isAllowedExternalUrl, isAppUrl } from '@shared/url-policy';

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
    'not a url',
    '',
  ])('rejects %s', (url) => {
    expect(isAllowedExternalUrl(url)).toBe(false);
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
