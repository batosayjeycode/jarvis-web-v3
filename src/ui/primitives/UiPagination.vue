<script setup lang="ts">
// Table footer, laid out like legacy (display-per-page with is-free-text + pagination-new): "Display [10] /
// 56 result(s)" on the left, rows per page typed freely; "Prev [page] / 6 Next" on the right, shown only when there is more than one page. It only emits; the
// page decides what a change means (ADR-015).
import { computed, ref, watch } from 'vue';
import { useUiId } from './composables/useId';
import UiIcon from './UiIcon.vue';

const page = defineModel<number>('page', { required: true });
const pageSize = defineModel<number>('pageSize', { required: true });
const props = withDefaults(
  defineProps<{
    total: number;
    label?: string;
    /** Optional largest rows-per-page value for Display (e.g. 100). Unset: any whole number from 1. */
    maxPageSize?: number;
  }>(),
  { label: 'Pagination' },
);
const emit = defineEmits<{
  /**
   * A typed value was refused because it is over a limit (Display above maxPageSize, a page after the last):
   * a message for the page to show, e.g. as a toast. Other invalid input is restored without a notice.
   */
  notice: [message: string];
}>();

const fmt = (n: number): string => n.toLocaleString('en-US');
const pageCount = computed(() => Math.max(1, Math.ceil(props.total / pageSize.value)));
const sizeId = useUiId('page-size');
const sizeText = ref(String(pageSize.value));
watch(pageSize, (n) => {
  sizeText.value = String(n);
});
const sizeHint = computed(
  () =>
    `Rows per page${props.maxPageSize === undefined ? '' : `, 1 to ${fmt(props.maxPageSize)}`}. Press Enter to apply.`,
);
/** A whole number of rows from 1 (up to maxPageSize when set); anything else restores the current value. */
function applySize(): void {
  const n = Number(sizeText.value.trim());
  const max = props.maxPageSize;
  const tooMany = max !== undefined && n > max;
  if (!Number.isSafeInteger(n) || n < 1 || tooMany) {
    sizeText.value = String(pageSize.value);
    if (tooMany) emit('notice', `Display can show at most ${fmt(max)} rows per page.`);
    return;
  }
  sizeText.value = String(n);
  if (n !== pageSize.value) pageSize.value = n;
}

const goId = useUiId('page-go');
const goText = ref(String(page.value));
watch(page, (p) => {
  goText.value = String(p);
});
/** Any existing page directly; a page after the last restores the current one with a notice. */
function go(target: number): void {
  const tooFar = Number.isSafeInteger(target) && target > pageCount.value;
  if (!Number.isSafeInteger(target) || target < 1 || tooFar) {
    goText.value = String(page.value);
    if (tooFar) emit('notice', `Page ${fmt(target)} doesn't exist. The last page is ${fmt(pageCount.value)}.`);
    return;
  }
  goText.value = String(target);
  if (target !== page.value) page.value = target;
}
</script>

<template>
  <div class="ui-pagination">
    <div class="ui-pagination__size">
      <label :for="sizeId">Display</label>
      <input
        :id="sizeId"
        v-model="sizeText"
        class="jv-input ui-pagination__size-input"
        type="text"
        inputmode="numeric"
        :aria-describedby="`${sizeId}-hint`"
        @keydown.enter.prevent="applySize"
        @blur="applySize"
      />
      <span :id="`${sizeId}-hint`" class="jv-visually-hidden">{{ sizeHint }}</span>
      <span class="ui-pagination__total" aria-live="polite">/ {{ fmt(total) }} result(s)</span>
    </div>
    <nav v-if="pageCount > 1" :aria-label="label" class="ui-pagination__nav">
      <button
        type="button"
        class="ui-pagination__step ui-pagination__step--prev"
        :disabled="page <= 1"
        @click="go(page - 1)"
      >
        <UiIcon name="chevron-left" :size="14" />Prev<span class="jv-visually-hidden">ious page</span>
      </button>
      <label :for="goId" class="jv-visually-hidden">Go to page</label>
      <input
        :id="goId"
        v-model="goText"
        class="jv-input ui-pagination__go-input"
        type="text"
        inputmode="numeric"
        @keydown.enter.prevent="go(Number(goText))"
        @blur="go(Number(goText))"
      />
      <span class="ui-pagination__count">/ {{ fmt(pageCount) }}</span>
      <button
        type="button"
        class="ui-pagination__step ui-pagination__step--next"
        :disabled="page >= pageCount"
        @click="go(page + 1)"
      >
        Next<span class="jv-visually-hidden"> page</span><UiIcon name="chevron-right" :size="14" />
      </button>
    </nav>
  </div>
</template>

<style scoped lang="scss">
.ui-pagination {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-3) var(--jv-space-4);
  align-items: center;
  justify-content: space-between;
  margin-top: var(--jv-space-3);
  padding-top: var(--jv-space-3);
  border-top: 1px solid var(--jv-color-border-subtle);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
}

.ui-pagination__size,
.ui-pagination__nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2);
  align-items: center;
}

.ui-pagination__size {
  flex-wrap: nowrap;
  white-space: nowrap;
}

// Compact boxed fields, centred numbers.
.ui-pagination__size-input,
.ui-pagination__go-input {
  flex: none;
  min-height: var(--jv-control-height-sm);
  padding: 0 var(--jv-space-2);
  font-size: var(--jv-font-size-sm);
  text-align: center;
}

.ui-pagination__size-input {
  width: 64px;
}

.ui-pagination__go-input {
  width: 52px;
}

.ui-pagination__nav {
  gap: 6px;
  margin-left: auto;
}

.ui-pagination__count {
  margin-right: 2px;
}

.ui-pagination__step {
  display: inline-flex;
  gap: 2px;
  align-items: center;
  height: var(--jv-control-height-sm);
  padding: 0 10px;
  border: 1px solid var(--jv-color-border-strong);
  border-radius: var(--jv-radius-sm);
  background: var(--jv-color-bg-surface);
  box-shadow: var(--jv-shadow-xs);
  color: var(--jv-color-text-strong);
  font: inherit;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color var(--jv-motion-fast),
    border-color var(--jv-motion-fast);

  &--prev {
    padding-left: 6px;
  }

  &--next {
    padding-right: 6px;
  }

  &:hover:not(:disabled) {
    border-color: var(--jv-color-border-hover);
    background: var(--jv-color-bg-subtle);
  }

  &:disabled {
    box-shadow: none;
    color: var(--jv-color-text-muted);
    cursor: not-allowed;
    opacity: 0.55;
  }
}
</style>
