import { describe, expect, it } from 'vitest';
import { must } from '../../helpers/must';
import {
  checkState,
  collapseValue,
  expandValue,
  filterOptions,
  fitTags,
  selectAllFlat,
  selectedTags,
  summaryLabel,
  toggleNode,
  type MultiOption,
} from '@/ui/primitives/multi-select';

const tree: MultiOption[] = [
  {
    value: 'skincare',
    label: 'Skincare',
    children: [
      { value: 'serum', label: 'Serum' },
      { value: 'toner', label: 'Toner' },
      { value: 'mask', label: 'Mask', disabled: true },
    ],
  },
  {
    value: 'makeup',
    label: 'Makeup',
    children: [
      {
        value: 'lips',
        label: 'Lips',
        children: [
          { value: 'lipstick', label: 'Lipstick' },
          { value: 'gloss', label: 'Lip Gloss' },
        ],
      },
      { value: 'eyes', label: 'Eyes' },
    ],
  },
  { value: 'other', label: 'Other' },
];

describe('tree value semantics', () => {
  it('expands branch values to their selectable leaves and drops unknown values', () => {
    expect([...expandValue(tree, ['skincare', 'ghost'])]).toEqual(['serum', 'toner']);
    expect([...expandValue(tree, ['lips', 'other'])]).toEqual(['lipstick', 'gloss', 'other']);
  });

  it('collapses a fully selected branch to the branch (legacy BRANCH_PRIORITY)', () => {
    const leaves = new Set(['lipstick', 'gloss', 'eyes', 'serum']);
    expect(collapseValue(tree, leaves)).toEqual(['serum', 'makeup']);
    expect(collapseValue(tree, new Set(['lipstick', 'gloss']))).toEqual(['lips']);
  });

  it('returns only leaves in leaf mode', () => {
    expect(collapseValue(tree, new Set(['lipstick', 'gloss', 'eyes']), 'leaf')).toEqual(['lipstick', 'gloss', 'eyes']);
  });

  it('treats a branch whose only unselected child is disabled as checked', () => {
    expect(checkState(must(tree[0]), new Set(['serum', 'toner']))).toBe('checked');
    expect(collapseValue(tree, new Set(['serum', 'toner']))).toEqual(['skincare']);
  });

  it('reports mixed and unchecked states', () => {
    expect(checkState(must(tree[1]), new Set(['eyes']))).toBe('mixed');
    expect(checkState(must(tree[1]), new Set())).toBe('unchecked');
  });

  it('toggles: mixed or unchecked selects all leaves, checked clears them', () => {
    const mixed = new Set(['eyes']);
    const all = toggleNode(must(tree[1]), mixed);
    expect([...all].sort()).toEqual(['eyes', 'gloss', 'lipstick']);
    expect([...toggleNode(must(tree[1]), all)]).toEqual([]);
    // Other selections are untouched.
    expect([...toggleNode(must(tree[2]), all)].sort()).toEqual(['eyes', 'gloss', 'lipstick', 'other']);
  });

  it('never toggles a disabled leaf', () => {
    expect([...toggleNode(must(must(must(tree[0]).children)[2]), new Set())]).toEqual([]);
  });
});

describe('filterOptions', () => {
  it('keeps ancestors of a match and only the matching children', () => {
    const result = filterOptions(tree, 'gloss');
    expect(result).toHaveLength(1);
    expect(must(result[0]).value).toBe('makeup');
    expect(must(must(result[0]).children).map((c) => c.value)).toEqual(['lips']);
    const lips = must(must(must(result[0]).children)[0]);
    expect(must(lips.children).map((c) => c.value)).toEqual(['gloss']);
  });

  it('keeps a matching branch whole', () => {
    expect(must(filterOptions(tree, 'skin')[0]).children).toHaveLength(3);
  });

  it('is case-insensitive and returns everything for a blank query', () => {
    expect(filterOptions(tree, 'LIP').map((o) => o.value)).toEqual(['makeup']);
    expect(filterOptions(tree, '  ')).toHaveLength(3);
  });
});

describe('flat helpers', () => {
  const flat: MultiOption[] = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta', disabled: true },
    { value: 'c', label: 'Gamma' },
  ];

  it('summarises the selection', () => {
    expect(summaryLabel(flat, [], 'All brands')).toBe('All brands');
    expect(summaryLabel(flat, ['c'], 'x')).toBe('Gamma');
    expect(summaryLabel(flat, ['a', 'c'], 'x')).toBe('2 selected');
  });

  it('selects all enabled visible options, keeping existing values and order', () => {
    expect(selectAllFlat(flat, ['c'])).toEqual(['c', 'a']);
    expect(selectAllFlat([must(flat[1])], [])).toEqual([]);
  });
});

describe('selectedTags / fitTags', () => {
  it('labels values in selection order; an unknown value keeps its raw value', () => {
    const options: MultiOption[] = [
      { value: 'a', label: 'Alpha' },
      { value: 'c', label: 'Gamma' },
    ];
    expect(selectedTags(options, ['c', 'a', 'zz'])).toEqual([
      { value: 'c', label: 'Gamma' },
      { value: 'a', label: 'Alpha' },
      { value: 'zz', label: 'zz' },
    ]);
  });

  it('fits tags on one line, keeping room for +N; at least one tag always shows', () => {
    expect(fitTags([], 300, 4, 44)).toBe(0);
    expect(fitTags([80, 80, 80], 250, 4, 44)).toBe(3); // 248: all fit, no +N needed
    expect(fitTags([80, 80, 80, 80], 250, 4, 44)).toBe(2); // a third would need 248 + 4 + 44 for +N
    expect(fitTags([400, 80], 300, 4, 44)).toBe(1); // the first shortens
  });
});
