/** Types of `check-env.mjs` for the unit tests (ADR 0028). */
export function languageOf(locale: string): 'es' | 'pt' | 'en';
export function satisfies(version: string, range: string): boolean;
export function evaluate(input: {
  node: string;
  npm: string;
  engines: { node?: string; npm?: string };
  locale: string;
  platform: string;
}): { ok: boolean; lines: string[] };
