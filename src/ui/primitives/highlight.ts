// Text split into plain and matching parts, for UiHighlight. Case-insensitive; with several terms the
// longest match wins at each position (legacy span-highlight sorted terms longest first), and every
// occurrence is marked, not only the first.

export interface HighlightPart {
  text: string;
  hit: boolean;
}

export function highlightParts(text: string, query: string | readonly string[]): HighlightPart[] {
  const terms = (typeof query === 'string' ? [query] : [...query])
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (!terms.length || !text) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const out: HighlightPart[] = [];
  let plainFrom = 0;
  let at = 0;
  while (at < text.length) {
    const term = terms.find((t) => lower.startsWith(t, at));
    if (!term) {
      at += 1;
      continue;
    }
    if (at > plainFrom) out.push({ text: text.slice(plainFrom, at), hit: false });
    out.push({ text: text.slice(at, at + term.length), hit: true });
    at += term.length;
    plainFrom = at;
  }
  if (plainFrom < text.length) out.push({ text: text.slice(plainFrom), hit: false });
  return out;
}
