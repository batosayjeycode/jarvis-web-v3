// UiDataTable types. Sorting itself is the caller's (pages keep business rules such as a pinned
// Grand Total row in their model); the table only shows and changes the sort state.

export interface DataColumn {
  key: string;
  label: string;
  align?: 'start' | 'end';
  sortable?: boolean;
  /** Stays visible while scrolling sideways. Sticky columns must come first and set `width`. */
  sticky?: boolean;
  /** Pixels. Required for sticky columns (their offsets add up). */
  width?: number;
  /**
   * With row details (UiDataTable `detail` slot): this column's cells carry the expand toggle before their content,
   * instead of a separate last column. Use it on the column whose text the details complete.
   */
  expands?: boolean;
  /** `false`: a table search never marks this column (e.g. row numbers, which are positions, not data). */
  marks?: boolean;
}

/** A top header cell spanning `span` leaf columns (e.g. a store over its Enter and Exit columns). */
export interface DataHeaderGroup {
  /** Empty for columns that have no group (e.g. the Date column). */
  label: string;
  span: number;
}

export interface DataSort {
  key: string;
  direction: 'asc' | 'desc';
}

/** Header click: a new column sorts ascending; the current one flips. Legacy tables cannot clear a sort. */
export const nextSort = (current: DataSort | null, key: string): DataSort =>
  current?.key === key && current.direction === 'asc' ? { key, direction: 'desc' } : { key, direction: 'asc' };

/** Left offsets of the sticky columns. */
export function stickyOffsets(columns: readonly DataColumn[]): Map<string, number> {
  const offsets = new Map<string, number>();
  let left = 0;
  for (const column of columns) {
    if (!column.sticky) break;
    offsets.set(column.key, left);
    left += column.width ?? 0;
  }
  return offsets;
}
