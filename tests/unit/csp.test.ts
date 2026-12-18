import { describe, expect, it } from 'vitest';
import { developmentCsp, PRODUCTION_CSP } from '@shared/csp';

function directives(csp: string): Map<string, string> {
  return new Map(
    csp.split(';').map((part) => {
      const [name = '', ...values] = part.trim().split(/\s+/);
      return [name, values.join(' ')];
    }),
  );
}

describe('PRODUCTION_CSP', () => {
  const d = directives(PRODUCTION_CSP);

  it('only allows scripts from the app itself', () => {
    expect(d.get('script-src')).toBe("'self'");
  });

  it('never references a remote origin', () => {
    expect(PRODUCTION_CSP).not.toMatch(/https?:\/\//);
    expect(PRODUCTION_CSP).not.toContain('*');
  });

  it('blocks plugins, base-uri hijacking and form posts', () => {
    expect(d.get('object-src')).toBe("'none'");
    expect(d.get('base-uri')).toBe("'none'");
    expect(d.get('form-action')).toBe("'none'");
  });

  it('never allows eval', () => {
    expect(PRODUCTION_CSP).not.toContain('unsafe-eval');
  });
});

describe('developmentCsp', () => {
  it('adds only the dev server origin and its websocket', () => {
    const d = directives(developmentCsp('http://localhost:5173'));
    expect(d.get('connect-src')).toBe("'self' http://localhost:5173 ws://localhost:5173");
    expect(d.get('script-src')).toContain('http://localhost:5173');
  });
});
