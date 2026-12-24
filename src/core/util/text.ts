/** An object with named values, as opposed to a list, a text or nothing: what a file gives may be any of them. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `text` without the characters of `edge` at its end. A loop: a pattern such as `/[-_]+$/` tries every run in it. */
export function trimEndOf(text: string, edge: string): string {
  let end = text.length;
  while (end > 0 && edge.includes(text.charAt(end - 1))) end -= 1;
  return text.slice(0, end);
}

/** Longer than any real name, title or user name. */
const MAX_SOUGHT = 200;

/**
 * Where `sought`, or the start of a very long one, is in `text`; -1 when it is not. For two texts that come from a file:
 * made for it, a long one is compared almost whole at every place of the other, which takes minutes (SA-20261224-34).
 */
export function placeIn(text: string, sought: string, from = 0): number {
  return text.indexOf(clipText(sought, MAX_SOUGHT), from);
}

/** At most `max` characters of `text`, never half of a character that takes two (an emoji, say). */
export function clipText(text: string, max: number): string {
  if (text.length <= max) return text;
  const last = text.charCodeAt(max - 1);
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? max - 1 : max);
}
