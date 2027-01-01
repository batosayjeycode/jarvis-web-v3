<script setup lang="ts" generic="R extends { id: string }">
// Data table (roadmap P1-UI-09, first cut): semantic <table> with a caption, sortable headers
// (`aria-sort`, one button per header), sticky leading columns, footer rows (e.g. Grand Total), a
// dimension-matched skeleton while loading and an empty slot. The scroll area is keyboard-scrollable.
// Large-data features (virtual rows, column resize) arrive with the pages that need them.
// Optional row details: with a `detail` slot, each row (or each one `hasDetail` allows) gets a toggle
// (aria-expanded / aria-controls) that opens a full-width row under it, for text too long for a cell. The toggle
// sits in the column marked `expands` (before its content), or else in a narrow last column.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useUiId } from './composables/useId';
import { useTextMarks } from './composables/useTextMarks';
import UiIcon from './UiIcon.vue';
import UiSkeleton from './UiSkeleton.vue';
import { nextSort, stickyOffsets, type DataColumn, type DataHeaderGroup, type DataSort } from './data-table';

const sort = defineModel<DataSort | null>('sort', { default: null });
const props = withDefaults(
  defineProps<{
    columns: readonly DataColumn[];
    rows: readonly R[];
    footRows?: readonly R[];
    /** A header row above the column labels; spans must add up to the number of columns. */
    headerGroups?: readonly DataHeaderGroup[];
    /** Names the table and its scroll region. */
    caption: string;
    loading?: boolean;
    skeletonRows?: number;
    /** Cell text when no `cell` slot handles it. */
    cellText?: (row: R, column: DataColumn) => string;
    /** Extra class for a body/footer cell (e.g. a colour band that fills the cell). */
    cellClass?: (row: R, column: DataColumn) => string | undefined;
    /** With a `detail` slot: which rows have details (default all). */
    hasDetail?: (row: R) => boolean;
    /** With a `detail` slot: the toggle's accessible name for a row (default "Details"). */
    detailLabel?: (row: R) => string;
    /**
     * Long tables: the table scrolls inside a box no taller than the window (`--ui-table-max-height` to change)
     * and the header row stays at its top.
     */
    stickyHeader?: boolean;
    /** Words to mark in the body cells (a table search's keyword); footer rows stay unmarked. */
    highlight?: string;
  }>(),
  { footRows: () => [], headerGroups: () => [], loading: false, skeletonRows: 5, stickyHeader: false, highlight: '' },
);
const slots = defineSlots<{
  /** A band joined to the top of the table, in the header's colour (e.g. its search box). */
  toolbar?: () => unknown;
  cell?: (props: { row: R; column: DataColumn; text: string; foot: boolean }) => unknown;
  empty?: () => unknown;
  detail?: (props: { row: R }) => unknown;
}>();

// Row details: open rows by id (`v-model:expanded` lets the page open or close them all); rows that leave the
// list (another page, a new search) close.
const expanded = defineModel<readonly string[]>('expanded', { default: () => [] });
const withDetail = computed(() => !!slots.detail);
const detailId = useUiId('row-detail');
const open = computed(() => new Set(expanded.value));
watch(
  () => props.rows.map((r) => r.id),
  (ids) => {
    const keep = new Set(ids);
    if (expanded.value.some((id) => !keep.has(id))) expanded.value = expanded.value.filter((id) => keep.has(id));
  },
);
const rowHasDetail = (row: R): boolean => withDetail.value && (props.hasDetail?.(row) ?? true);
const isOpen = (row: R): boolean => open.value.has(row.id);
function toggle(row: R): void {
  expanded.value = open.value.has(row.id) ? expanded.value.filter((id) => id !== row.id) : [...expanded.value, row.id];
}
/** The column whose cells carry the toggle; null puts it in a last column of its own. */
const toggleKey = computed(() => (withDetail.value ? (props.columns.find((c) => c.expands)?.key ?? null) : null));
const toggleColumn = computed(() => withDetail.value && toggleKey.value === null);
const span = computed(() => props.columns.length + (toggleColumn.value ? 1 : 0));
// Details stay pinned to the visible width while the table scrolls sideways: the scroll area's width is measured
// (only while some row is open) and the details box is sticky at its left edge with exactly that width.
const scroller = ref<HTMLElement | null>(null);
const viewWidth = ref(0);
let resize: ResizeObserver | null = null;
watch(
  () => open.value.size > 0 && scroller.value !== null,
  (active) => {
    resize?.disconnect();
    resize = null;
    const el = scroller.value;
    if (!active || !el) return;
    viewWidth.value = el.clientWidth;
    if (typeof ResizeObserver === 'function') {
      resize = new ResizeObserver(() => {
        viewWidth.value = el.clientWidth;
      });
      resize.observe(el);
    }
  },
);
onBeforeUnmount(() => {
  resize?.disconnect();
});
useTextMarks(
  scroller,
  () => props.highlight,
  'tbody > tr:not(.ui-table__detail) > :is(td, th):not(.ui-table__cell--no-marks)',
);
const detailStyle = computed(() => (viewWidth.value ? { width: `${String(viewWidth.value)}px` } : {}));

const offsets = computed(() => stickyOffsets(props.columns));
const lastSticky = computed(() => [...offsets.value.keys()].at(-1));

function cellStyle(column: DataColumn): Record<string, string> {
  const style: Record<string, string> = {};
  if (column.width) style.minWidth = style.width = `${column.width}px`;
  const left = offsets.value.get(column.key);
  if (left !== undefined) style.left = `${left}px`;
  return style;
}
const classes = (column: DataColumn, i: number) => ({
  'ui-table__cell--end': column.align === 'end',
  'ui-table__cell--sticky': offsets.value.has(column.key),
  'ui-table__cell--sticky-first': offsets.value.has(column.key) && i === 0,
  'ui-table__cell--sticky-last': column.key === lastSticky.value,
  'ui-table__cell--no-marks': column.marks === false,
});
const ariaSort = (column: DataColumn): 'ascending' | 'descending' | 'none' | undefined => {
  if (!column.sortable) return undefined;
  if (sort.value?.key !== column.key) return 'none';
  return sort.value.direction === 'asc' ? 'ascending' : 'descending';
};
function text(row: R, column: DataColumn): string {
  if (props.cellText) return props.cellText(row, column);
  const value = (row as Record<string, unknown>)[column.key];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}
const showSkeleton = computed(() => props.loading && props.rows.length === 0);
const showEmpty = computed(() => !props.loading && props.rows.length === 0 && props.footRows.length === 0);
</script>

<template>
  <div
    class="ui-table"
    :class="{ 'ui-table--busy': loading, 'ui-table--sticky-head': stickyHeader, 'ui-table--toolbar': !!slots.toolbar }"
  >
    <div v-if="slots.toolbar" class="ui-table__toolbar jv-no-print"><slot name="toolbar" /></div>
    <div v-if="loading" class="ui-table__busy" aria-hidden="true"></div>
    <div v-if="showEmpty && $slots.empty" class="ui-table__empty"><slot name="empty" /></div>
    <div v-else ref="scroller" class="ui-table__scroll" role="region" :aria-label="caption" tabindex="0">
      <table class="jv-table ui-table__table" :aria-busy="loading || undefined">
        <caption class="jv-visually-hidden">
          {{
            caption
          }}
        </caption>
        <template v-if="headerGroups.length">
          <colgroup v-for="(group, g) in headerGroups" :key="`cg${g}`" :span="group.span"></colgroup>
        </template>
        <thead>
          <tr v-if="headerGroups.length" class="ui-table__groups">
            <template v-for="(group, g) in headerGroups" :key="`g${g}`">
              <td v-if="!group.label" :colspan="group.span" class="ui-table__group-gap"></td>
              <th v-else scope="colgroup" :colspan="group.span" class="ui-table__group">{{ group.label }}</th>
            </template>
            <td v-if="toggleColumn" class="ui-table__group-gap"></td>
          </tr>
          <tr>
            <th
              v-for="(column, i) in columns"
              :key="column.key"
              scope="col"
              :class="classes(column, i)"
              :style="cellStyle(column)"
              :aria-sort="ariaSort(column)"
            >
              <!-- Lines the label up with the text after the row toggles below. -->
              <span v-if="column.key === toggleKey" class="ui-table__head-space" aria-hidden="true"></span>
              <button
                v-if="column.sortable"
                type="button"
                class="ui-table__sort"
                @click="sort = nextSort(sort, column.key)"
              >
                {{ column.label }}
                <UiIcon
                  :name="
                    sort?.key === column.key ? (sort.direction === 'asc' ? 'arrow-up' : 'arrow-down') : 'chevron-down'
                  "
                  :size="12"
                  :class="{ 'ui-table__sort-idle': sort?.key !== column.key }"
                />
              </button>
              <template v-else>{{ column.label }}</template>
            </th>
            <th v-if="toggleColumn" scope="col" class="ui-table__toggle-cell">
              <span class="jv-visually-hidden">Details</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <template v-if="showSkeleton">
            <tr v-for="n in skeletonRows" :key="`s${n}`" aria-hidden="true">
              <td
                v-for="(column, i) in columns"
                :key="column.key"
                :class="classes(column, i)"
                :style="cellStyle(column)"
              >
                <UiSkeleton width="80%" height="14px" />
              </td>
              <td v-if="toggleColumn" class="ui-table__toggle-cell"></td>
            </tr>
          </template>
          <template v-for="row in rows" v-else :key="row.id">
            <tr :class="{ 'ui-table__row--open': isOpen(row) }">
              <template v-for="(column, i) in columns" :key="column.key">
                <th
                  v-if="i === 0"
                  scope="row"
                  :class="[classes(column, i), cellClass?.(row, column)]"
                  :style="cellStyle(column)"
                >
                  <span v-if="column.key === toggleKey" class="ui-table__expander">
                    <button
                      v-if="rowHasDetail(row)"
                      type="button"
                      class="ui-table__toggle"
                      :aria-expanded="isOpen(row)"
                      :aria-controls="isOpen(row) ? `${detailId}-${row.id}` : undefined"
                      :aria-label="detailLabel?.(row) ?? 'Details'"
                      @click="toggle(row)"
                    >
                      <UiIcon name="chevron-down" :size="16" />
                    </button>
                    <span v-else class="ui-table__toggle-space" aria-hidden="true"></span>
                    <span class="ui-table__expander-main">
                      <slot name="cell" :row="row" :column="column" :text="text(row, column)" :foot="false">{{
                        text(row, column)
                      }}</slot>
                    </span>
                  </span>
                  <slot v-else name="cell" :row="row" :column="column" :text="text(row, column)" :foot="false">{{
                    text(row, column)
                  }}</slot>
                </th>
                <td v-else :class="[classes(column, i), cellClass?.(row, column)]" :style="cellStyle(column)">
                  <span v-if="column.key === toggleKey" class="ui-table__expander">
                    <button
                      v-if="rowHasDetail(row)"
                      type="button"
                      class="ui-table__toggle"
                      :aria-expanded="isOpen(row)"
                      :aria-controls="isOpen(row) ? `${detailId}-${row.id}` : undefined"
                      :aria-label="detailLabel?.(row) ?? 'Details'"
                      @click="toggle(row)"
                    >
                      <UiIcon name="chevron-down" :size="16" />
                    </button>
                    <span v-else class="ui-table__toggle-space" aria-hidden="true"></span>
                    <span class="ui-table__expander-main">
                      <slot name="cell" :row="row" :column="column" :text="text(row, column)" :foot="false">{{
                        text(row, column)
                      }}</slot>
                    </span>
                  </span>
                  <slot v-else name="cell" :row="row" :column="column" :text="text(row, column)" :foot="false">{{
                    text(row, column)
                  }}</slot>
                </td>
              </template>
              <td v-if="toggleColumn" class="ui-table__toggle-cell">
                <button
                  v-if="rowHasDetail(row)"
                  type="button"
                  class="ui-table__toggle"
                  :aria-expanded="isOpen(row)"
                  :aria-controls="isOpen(row) ? `${detailId}-${row.id}` : undefined"
                  :aria-label="detailLabel?.(row) ?? 'Details'"
                  @click="toggle(row)"
                >
                  <UiIcon name="chevron-down" :size="16" />
                </button>
              </td>
            </tr>
            <tr v-if="isOpen(row) && rowHasDetail(row)" :id="`${detailId}-${row.id}`" class="ui-table__detail">
              <td :colspan="span">
                <div class="ui-table__detail-box" :style="detailStyle"><slot name="detail" :row="row" /></div>
              </td>
            </tr>
          </template>
        </tbody>
        <tfoot v-if="footRows.length && !showSkeleton">
          <tr v-for="row in footRows" :key="row.id">
            <template v-for="(column, i) in columns" :key="column.key">
              <th
                v-if="i === 0"
                scope="row"
                :class="[classes(column, i), cellClass?.(row, column)]"
                :style="cellStyle(column)"
              >
                <slot name="cell" :row="row" :column="column" :text="text(row, column)" :foot="true">{{
                  text(row, column)
                }}</slot>
              </th>
              <td v-else :class="[classes(column, i), cellClass?.(row, column)]" :style="cellStyle(column)">
                <slot name="cell" :row="row" :column="column" :text="text(row, column)" :foot="true">{{
                  text(row, column)
                }}</slot>
              </td>
            </template>
            <td v-if="toggleColumn" class="ui-table__toggle-cell"></td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '../tokens/breakpoints' as bp;

.ui-table {
  position: relative;
}

// Loading keeps text at full contrast (no dimming); a bar shows that new data is on its way.
.ui-table__busy {
  position: absolute;
  z-index: 3;
  top: 0;
  right: 0;
  left: 0;
  height: 3px;
  overflow: hidden;
  background: var(--jv-color-bg-subtle);

  &::after {
    content: '';
    position: absolute;
    width: 30%;
    height: 100%;
    background: var(--jv-color-action-primary);
    animation: ui-table-busy 1.2s ease-in-out infinite;
  }
}

@keyframes ui-table-busy {
  from {
    left: -30%;
  }

  to {
    left: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ui-table__busy::after {
    width: 100%;
    animation: none;
  }
}

.ui-table__scroll {
  // The containing block of anything absolutely positioned in a cell (e.g. visually hidden text): otherwise it
  // escapes the scroll box's clipping and stretches the page to the table's full height.
  position: relative;
  overflow: auto;
  max-width: 100%;
}

// Sticky header: the box scrolls both ways, at most the window's height less the top bar and some room for the
// page around it, so the whole box (and its sideways scrollbar) fits on screen. The header is pinned to its top;
// sticky columns in it stay pinned to the left too. z-index 2 keeps it over the body's sticky cells (1) and
// under the loading bar (3).
.ui-table--sticky-head .ui-table__scroll {
  max-height: var(--ui-table-max-height, max(320px, calc(100dvh - 180px)));
}

.ui-table--sticky-head .ui-table__table thead {
  position: sticky;
  z-index: 2;
  top: 0;
}

.ui-table__table {
  width: max-content;
  min-width: 100%;
  border-collapse: separate;
  border-spacing: 0;

  // A body row header reads as data: centred like the other cells of its row (header cells stay top-aligned).
  th[scope='row'] {
    font-weight: inherit;
    text-align: left;
    vertical-align: middle;
  }

  tbody > tr > *,
  tfoot > tr > * {
    border-bottom: 1px solid var(--jv-color-border-row);
    background: var(--jv-color-bg-surface);
  }

  tbody > tr:hover > * {
    background: var(--jv-color-bg-row-hover);
  }

  tfoot th,
  tfoot td {
    font-weight: 600;
  }
}

// The header band has softly rounded top corners.
.ui-table__table thead tr:first-child > :first-child {
  border-top-left-radius: var(--jv-radius-sm);
}

.ui-table__table thead tr:first-child > :last-child {
  border-top-right-radius: var(--jv-radius-sm);
}

// Toolbar: the top of the header band (same colour), with the rounded corners; the column labels continue it
// below a hairline, so the search reads as part of the table.
.ui-table__toolbar {
  padding: var(--jv-space-2) var(--jv-space-3);
  border-bottom: 1px solid var(--jv-color-border-row);
  border-radius: var(--jv-radius-md) var(--jv-radius-md) 0 0;
  background: var(--jv-color-bg-subtle);
}

.ui-table--toolbar .ui-table__table thead tr:first-child > * {
  border-radius: 0;
}

// The loading bar runs along the top of the column labels, under the toolbar.
.ui-table--toolbar .ui-table__busy {
  top: auto;
}

.ui-table__cell--end {
  text-align: right;
}

// Only the first sticky column stays fixed on phones; all of them from tablet up.
.ui-table__cell--sticky-first,
.ui-table__cell--sticky {
  @include bp.up(tablet) {
    position: sticky;
    z-index: 1;
    background: var(--jv-color-bg-surface);
  }
}

.ui-table__cell--sticky-first {
  position: sticky;
  z-index: 1;
  background: var(--jv-color-bg-surface);
}

// Whole-pixel row heights: sticky cells are painted on their own layer, which rounds a fractional row edge
// differently from the scrolling cells, so a 1px row border could vanish or double beside them on dense screens.
.ui-table__table th,
.ui-table__table td {
  line-height: var(--jv-line-height-base);

  @supports (line-height: round(1.5em, 1px)) {
    line-height: round(calc(var(--jv-line-height-base) * 1em), 1px);
  }
}

.ui-table__cell--sticky-last {
  @include bp.up(tablet) {
    box-shadow: inset -1px 0 0 var(--jv-color-border);
  }
}

.ui-table__group-gap {
  background: var(--jv-color-bg-subtle);
}

.ui-table__group {
  text-align: center;
  border-bottom: 1px solid var(--jv-color-border-row);
}

thead .ui-table__cell--sticky,
thead .ui-table__cell--sticky-first {
  z-index: 2;
  background: var(--jv-color-bg-subtle);
}

.ui-table__sort {
  display: inline-flex;
  gap: var(--jv-space-1);
  align-items: center;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: inherit;
  cursor: pointer;
}

.ui-table__sort {
  &:hover {
    color: var(--jv-color-text-strong);
  }
}

.ui-table__sort-idle {
  opacity: 0.35;
}

.ui-table__empty {
  padding: var(--jv-space-5) 0;
}

// Row details: a narrow last column with the toggle; the open row and its details read as one block.
.ui-table__toggle-cell {
  width: 40px;
  min-width: 40px;
  padding-right: var(--jv-space-2);
  padding-left: var(--jv-space-2);
  text-align: center;
}

.ui-table__expander {
  display: flex;
  gap: var(--jv-space-1);
  align-items: center;
  min-width: 0;
}

.ui-table__expander-main {
  flex: 1;
  min-width: 0;
}

.ui-table__toggle-space {
  flex: none;
  width: 24px;
}

.ui-table__head-space {
  display: inline-block;
  // The toggle (24px) and the gap after it.
  width: calc(24px + var(--jv-space-1));
}

.ui-table__toggle {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--jv-radius-sm);
  vertical-align: middle;
  background: none;
  color: var(--jv-color-text-muted);
  cursor: pointer;

  :deep(svg) {
    transition: transform var(--jv-motion-fast) ease-out;
  }

  &[aria-expanded='true'] :deep(svg) {
    transform: rotate(180deg);
  }

  &:hover {
    background: var(--jv-color-bg-muted);
    color: var(--jv-color-text-strong);
  }

  &:focus-visible {
    outline: 2px solid var(--jv-color-focus-ring);
    outline-offset: 1px;
  }
}

.ui-table__table tbody > tr.ui-table__row--open > * {
  border-bottom-color: transparent;
  background: var(--jv-color-bg-row-hover);
}

.ui-table__table tbody > tr.ui-table__detail > td {
  padding: 0;
  background: var(--jv-color-bg-row-hover);
  white-space: normal;
}

.ui-table__detail-box {
  position: sticky;
  left: 0;
  box-sizing: border-box;
  max-width: 100%;
  padding: 0 var(--jv-space-3) var(--jv-space-3);
}

// In a PDF (`jv-pdf`, platform/export/pdf) or on paper the idle sort arrows are noise; the active one shows the order.
// The whole selector sits in :global(): `:global(.jv-pdf) .x` would compile to `.jv-pdf` alone and hide the report.
:global(.jv-pdf .ui-table__sort-idle) {
  display: none;
}

@media print {
  .ui-table__sort-idle {
    display: none;
  }
}
</style>
