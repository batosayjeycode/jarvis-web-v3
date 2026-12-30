// UiMultiSelect logic, kept pure so the value semantics are explicit and tested.
//
// Tree values follow legacy vue-treeselect's default (`valueConsistsOf: BRANCH_PRIORITY`): when
// every child of a branch is selected, the value holds the branch instead of its children.
// `leaf` mode returns only leaves. Internally a selection is always the set of selected leaves.

export interface MultiOption {
  value: string;
  label: string;
  disabled?: boolean;
  /** Flat mode: options with the same group are listed under that heading. */
  group?: string;
  /** Tree mode: child options. */
  children?: readonly MultiOption[];
}

export type TreeValueMode = 'branch-priority' | 'leaf';
export type CheckState = 'checked' | 'unchecked' | 'mixed';

const isBranch = (o: MultiOption): boolean => !!o.children?.length;

/** Every selectable (non-disabled) leaf value under `option` (itself if a leaf). */
export function leavesOf(option: MultiOption): string[] {
  if (!isBranch(option)) return option.disabled ? [] : [option.value];
  if (option.disabled) return [];
  return (option.children ?? []).flatMap(leavesOf);
}

function indexByValue(options: readonly MultiOption[], map = new Map<string, MultiOption>()): Map<string, MultiOption> {
  for (const o of options) {
    map.set(o.value, o);
    if (o.children) indexByValue(o.children, map);
  }
  return map;
}

/** Model values (branches and/or leaves) → the set of selected leaves. Unknown values are dropped. */
export function expandValue(options: readonly MultiOption[], values: readonly string[]): Set<string> {
  const index = indexByValue(options);
  const leaves = new Set<string>();
  for (const v of values) {
    const option = index.get(v);
    if (!option) continue;
    // A disabled leaf that is already selected stays selected (it just cannot be toggled).
    if (!isBranch(option)) leaves.add(option.value);
    else for (const leaf of leavesOf(option)) leaves.add(leaf);
  }
  return leaves;
}

export function checkState(option: MultiOption, leaves: ReadonlySet<string>): CheckState {
  if (!isBranch(option)) return leaves.has(option.value) ? 'checked' : 'unchecked';
  const all = leavesOf(option);
  const count = all.filter((l) => leaves.has(l)).length;
  if (count === 0) return 'unchecked';
  return count === all.length ? 'checked' : 'mixed';
}

/** Toggle a node: a checked node clears its leaves; unchecked or mixed selects them all. */
export function toggleNode(option: MultiOption, leaves: ReadonlySet<string>): Set<string> {
  const next = new Set(leaves);
  const targets = leavesOf(option);
  if (checkState(option, leaves) === 'checked') for (const l of targets) next.delete(l);
  else for (const l of targets) next.add(l);
  return next;
}

/** Selected leaves → model values, in option order. */
export function collapseValue(
  options: readonly MultiOption[],
  leaves: ReadonlySet<string>,
  mode: TreeValueMode = 'branch-priority',
): string[] {
  const out: string[] = [];
  const walk = (list: readonly MultiOption[]): void => {
    for (const o of list) {
      if (!isBranch(o)) {
        if (leaves.has(o.value)) out.push(o.value);
      } else if (mode === 'branch-priority' && leavesOf(o).length > 0 && checkState(o, leaves) === 'checked') {
        out.push(o.value);
      } else {
        walk(o.children ?? []);
      }
    }
  };
  walk(options);
  return out;
}

/** Options whose label contains the query (case-insensitive); in a tree, matches keep their ancestors. */
export function filterOptions(options: readonly MultiOption[], query: string): MultiOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...options];
  return options.flatMap((o): MultiOption[] => {
    if (o.label.toLowerCase().includes(q)) return [o];
    if (!o.children) return [];
    const children = filterOptions(o.children, query);
    return children.length ? [{ ...o, children }] : [];
  });
}

/** Trigger text: placeholder, the one selected label, or "N selected". */
export function summaryLabel(options: readonly MultiOption[], values: readonly string[], placeholder: string): string {
  if (values.length === 0) return placeholder;
  if (values.length === 1) return indexByValue(options).get(values[0] ?? '')?.label ?? '1 selected';
  return `${values.length} selected`;
}

/** Flat Select all: every enabled option in `visible` added to the current values (order kept). */
export function selectAllFlat(visible: readonly MultiOption[], values: readonly string[]): string[] {
  const next = [...values];
  for (const o of visible) if (!o.disabled && !next.includes(o.value)) next.push(o.value);
  return next;
}

/** The selected values as tags, in selection order. A value no option knows keeps its raw value as label. */
export function selectedTags(
  options: readonly MultiOption[],
  values: readonly string[],
): { value: string; label: string }[] {
  const index = indexByValue(options);
  return values.map((value) => ({ value, label: index.get(value)?.label ?? value }));
}

/**
 * How many tags fit on one line of `available` px, keeping room for a "+N" chip of `moreWidth` px when some
 * do not fit. At least one tag always shows (it shortens with an ellipsis rather than leaving only "+N").
 */
export function fitTags(widths: readonly number[], available: number, gap: number, moreWidth: number): number {
  let used = 0;
  let count = 0;
  for (const [i, width] of widths.entries()) {
    const next = used + (count ? gap : 0) + width;
    const rest = widths.length - (i + 1);
    if (next + (rest ? gap + moreWidth : 0) > available) break;
    used = next;
    count += 1;
  }
  return widths.length ? Math.max(count, 1) : 0;
}
