const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapes text for HTML content and attribute values. All user data goes through this. */
export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);
}

/** Safe CSS class/identifier fragment from arbitrary text. */
export function cssIdent(text: string): string {
  return text.replace(/[^a-zA-Z0-9_-]/g, '-');
}
