// Text split into plain and matching parts, for UiHighlight and the table search marks. Case- and
// accent-insensitive ("cafe" marks "Café"); with several terms the longest match wins at each position (legacy
// span-highlight sorted terms longest first), and every occurrence is marked, not only the first.

export interface HighlightPart {
  text: string;
  hit: boolean;
}

/** One character folded to lower case without its accent, keeping one character per character (so the
 * positions found in the folded text are the positions in the original). */
function foldChar(ch: string): string {
  const base = ch
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (base.length === 1) return base;
  const lower = ch.toLowerCase();
  return lower.length === 1 ? lower : ch;
}
const fold = (s: string): string => Array.from(s, (ch) => (ch.length === 1 ? foldChar(ch) : ch)).join('');

const termsOf = (query: string | readonly string[]): string[] =>
  (typeof query === 'string' ? [query] : [...query])
    .map((t) => fold(t.trim()))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

/** Where the terms occur in `text`: [start, end) pairs, in order, never overlapping. */
export function matchRanges(text: string, query: string | readonly string[]): [number, number][] {
  const terms = termsOf(query);
  if (!terms.length || !text) return [];
  const folded = fold(text);
  const out: [number, number][] = [];
  let at = 0;
  while (at < folded.length) {
    const term = terms.find((t) => folded.startsWith(t, at));
    if (!term) {
      at += 1;
      continue;
    }
    out.push([at, at + term.length]);
    at += term.length;
  }
  return out;
}

export function highlightParts(text: string, query: string | readonly string[]): HighlightPart[] {
  const ranges = matchRanges(text, query);
  if (!ranges.length) return [{ text, hit: false }];
  const out: HighlightPart[] = [];
  let from = 0;
  for (const [start, end] of ranges) {
    if (start > from) out.push({ text: text.slice(from, start), hit: false });
    out.push({ text: text.slice(start, end), hit: true });
    from = end;
  }
  if (from < text.length) out.push({ text: text.slice(from), hit: false });
  return out;
}
