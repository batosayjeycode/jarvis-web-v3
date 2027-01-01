// Marks the words of a search in the text inside an element, without touching its markup: the browser paints
// them (CSS Custom Highlight API, `::highlight(jv-search-match)` in tokens/_base.scss). So it works whatever a
// cell holds (links, tags, buttons) and never changes what is read or clicked. Browsers without the API show
// no marks; the search itself is unaffected.

import { onBeforeUnmount, watch, type Ref } from 'vue';
import { matchRanges } from '../highlight';

export const SEARCH_MARK = 'jv-search-match';

// One highlight shared by every marked element on the page; each keeps track of its own ranges.
let shared: Highlight | null = null;
function registry(): Highlight | null {
  if (typeof CSS === 'undefined' || !('highlights' in CSS) || typeof Highlight === 'undefined') return null;
  if (!shared) {
    shared = new Highlight();
    CSS.highlights.set(SEARCH_MARK, shared);
  }
  return shared;
}

/**
 * Marks the words of `query()` in the text of the `selector` elements inside `root`, again after every change
 * of the query or of the element's content (paging, sorting, new rows).
 */
export function useTextMarks(root: Readonly<Ref<HTMLElement | null>>, query: () => string, selector: string): void {
  let mine: Range[] = [];
  let frame = 0;
  let observer: MutationObserver | null = null;

  function clear(): void {
    for (const r of mine) shared?.delete(r);
    mine = [];
  }
  function paint(): void {
    frame = 0;
    clear();
    const marks = registry();
    const el = root.value;
    const terms = query().trim().split(/\s+/).filter(Boolean);
    if (!marks || !el || !terms.length) return;
    for (const cell of el.querySelectorAll(selector)) {
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const [start, end] of matchRanges(node.nodeValue ?? '', terms)) {
          const range = new Range();
          range.setStart(node, start);
          range.setEnd(node, end);
          marks.add(range);
          mine.push(range);
        }
      }
    }
  }
  function schedule(): void {
    if (frame || typeof requestAnimationFrame !== 'function') return;
    frame = requestAnimationFrame(paint);
  }

  watch(
    [root, query],
    ([el, q]) => {
      observer?.disconnect();
      observer = null;
      if (!el || !q.trim() || !registry() || typeof MutationObserver !== 'function') {
        clear();
        return;
      }
      observer = new MutationObserver(schedule);
      observer.observe(el, { childList: true, subtree: true, characterData: true });
      schedule();
    },
    { flush: 'post' },
  );
  onBeforeUnmount(() => {
    observer?.disconnect();
    if (frame) cancelAnimationFrame(frame);
    clear();
  });
}
