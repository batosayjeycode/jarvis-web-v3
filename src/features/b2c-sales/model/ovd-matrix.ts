// OVD matrix rules (legacy saveInlineAddNew / onEditInlineUpdate): label, From and To are required, whole
// numbers, From ≤ To. jarvis-api counts an order in every range whose bounds hold its total paid (both bounds
// included) and drops orders in no range, so overlaps and gaps are pointed out (they are not blocked).

import type { OvdRange, OvdRangeInput } from '../api/sales-operation';

export interface RangeDraft {
  label: string;
  from: string;
  to: string;
}
export const emptyDraft = (): RangeDraft => ({ label: '', from: '', to: '' });
export const draftOf = (r: OvdRange): RangeDraft => ({ label: r.label, from: String(r.from), to: String(r.to) });

const WHOLE = /^\d+$/;

export function validateDraft(d: RangeDraft): { value: OvdRangeInput } | { error: string } {
  const label = d.label.trim();
  const from = d.from.trim();
  const to = d.to.trim();
  if (!label || !from || !to) return { error: 'Enter the label, From Value and To Value.' };
  if (!WHOLE.test(from) || !WHOLE.test(to)) return { error: 'From Value and To Value must be whole numbers.' };
  const value = { label, from: Number(from), to: Number(to) };
  if (value.from > value.to) return { error: 'From Value must be less than or equal to To Value.' };
  return { value };
}

export interface RangeIssue {
  kind: 'overlap' | 'gap';
  text: string;
}

/** Overlapping ranges (orders counted twice) and gaps between ranges (orders not counted), lowest first. */
export function rangeIssues(ranges: readonly OvdRange[], format: (n: number) => string): RangeIssue[] {
  const sorted = [...ranges].sort((a, b) => a.from - b.from || a.to - b.to);
  const out: RangeIssue[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (!prev || !cur) continue;
    if (cur.from <= prev.to)
      out.push({
        kind: 'overlap',
        text: `“${prev.label}” and “${cur.label}” overlap: an order of ${format(cur.from)} to ${format(Math.min(prev.to, cur.to))} is counted in both.`,
      });
    else if (cur.from > prev.to + 1)
      out.push({
        kind: 'gap',
        text: `No range covers ${format(prev.to + 1)} to ${format(cur.from - 1)}: those orders are not counted.`,
      });
  }
  return out;
}
