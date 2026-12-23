/** Readable, filesystem- and git-friendly identifiers. */

export function slugify(text: string): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug === '' ? 'item' : /^[a-z0-9]/.test(slug) ? slug : `x-${slug}`;
}

/** 6 random base-36 characters (Web Crypto: available in Node, Electron and the browser). */
function randomSuffix(): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

/** `prefix-k3f9x2`, guaranteed not to be in `taken`. */
export function newId(prefix: string, taken: Iterable<string> = []): string {
  const used = new Set(taken);
  const base = slugify(prefix);
  for (;;) {
    const id = `${base}-${randomSuffix()}`;
    if (!used.has(id)) return id;
  }
}

/**
 * Hands out `base`, `base-2`, `base-3`… (slugified), never the same id twice, in linear time overall: imports
 * call it once per item, and copying the taken set on every call made a large file freeze the app (SA-20261223-02).
 */
export function idAllocator(): (base: string) => string {
  const taken = new Set<string>();
  const nextSuffix = new Map<string, number>();
  return (base) => {
    const slug = slugify(base);
    let id = slug;
    if (taken.has(id)) {
      let n = nextSuffix.get(slug) ?? 2;
      while (taken.has(`${slug}-${n}`)) n++;
      id = `${slug}-${n}`;
      nextSuffix.set(slug, n + 1);
    }
    taken.add(id);
    return id;
  };
}

/** `base`, or `base-2`, `base-3`… whichever is free. */
export function uniqueId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const slug = slugify(base);
  if (!used.has(slug)) return slug;
  for (let n = 2; ; n++) {
    const candidate = `${slug}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
}
