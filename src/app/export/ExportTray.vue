<script setup lang="ts">
// Background export cards (legacy download-csv-wrappers), bottom right. Closing a card stops its job.
import { UiIcon, UiIconButton, UiSpinner } from '@/ui/primitives';
import { useExportStore, type ExportJob } from './store';

const exports = useExportStore();

const title = (job: ExportJob): string => `${job.fileName}.${job.format}`;
const status = (job: ExportJob): string =>
  ({
    waiting: 'Preparing your file…',
    saving: 'Downloading…',
    done: 'Downloaded',
    link: 'Ready. Open the file to download it.',
    expired: `Still being prepared. It will be sent to ${job.email || 'your email'}.`,
    failed: 'Something went wrong. Contact the administrator.',
  })[job.status];
</script>

<template>
  <section v-if="exports.jobs.length" class="export-tray jv-no-print" aria-label="Exports">
    <ul class="export-tray__list" aria-live="polite">
      <li v-for="job in exports.jobs" :key="job.id" class="export-tray__item" :class="`is-${job.status}`">
        <span class="export-tray__icon" aria-hidden="true">
          <UiSpinner v-if="job.status === 'waiting' || job.status === 'saving'" :size="16" />
          <UiIcon v-else-if="job.status === 'done' || job.status === 'link'" name="check-circle" :size="18" />
          <UiIcon v-else name="alert-circle" :size="18" />
        </span>
        <span class="export-tray__text">
          <span class="export-tray__name" :title="title(job)">{{ title(job) }}</span>
          <span class="export-tray__status">{{ status(job) }}</span>
          <a
            v-if="job.status === 'link'"
            class="export-tray__link"
            :href="job.url"
            target="_blank"
            rel="noopener noreferrer"
            >Open file</a
          >
          <button
            v-else-if="job.status === 'waiting'"
            type="button"
            class="export-tray__link"
            @click="exports.checkNow(job.id)"
          >
            Check now
          </button>
        </span>
        <UiIconButton
          icon="close"
          :label="job.status === 'waiting' ? `Stop waiting for ${title(job)}` : `Close ${title(job)}`"
          size="sm"
          @click="exports.dismiss(job.id)"
        />
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.export-tray {
  position: fixed;
  right: var(--jv-space-4);
  bottom: var(--jv-space-4);
  z-index: var(--jv-z-toast);
  width: min(360px, calc(100vw - 2 * var(--jv-space-4)));

  @include bp.down(tablet) {
    right: var(--jv-space-3);
    bottom: var(--jv-space-3);
    width: calc(100vw - 2 * var(--jv-space-3));
  }
}

.export-tray__list {
  display: grid;
  gap: var(--jv-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.export-tray__item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: var(--jv-space-3);
  align-items: start;
  padding: var(--jv-space-3);
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-md);
  background: var(--jv-color-bg-surface);
  box-shadow: var(--jv-shadow-popover);
  animation: jv-pop var(--jv-motion-fast) ease-out;
}

.export-tray__icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--jv-color-action-primary) 10%, var(--jv-color-bg-surface));
  color: var(--jv-color-action-primary);

  .is-done &,
  .is-link & {
    background: color-mix(in srgb, var(--jv-color-text-success) 10%, var(--jv-color-bg-surface));
    color: var(--jv-color-text-success);
  }

  .is-expired &,
  .is-failed & {
    background: var(--jv-color-bg-danger-subtle);
    color: var(--jv-color-text-danger);
  }
}

.export-tray__text {
  display: grid;
  gap: 2px;
  min-width: 0;
  font-size: var(--jv-font-size-sm);
}

.export-tray__name {
  overflow: hidden;
  color: var(--jv-color-text-strong);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.export-tray__status {
  color: var(--jv-color-text-muted);
  overflow-wrap: anywhere;
}

.export-tray__link {
  justify-self: start;
  padding: 0;
  border: 0;
  background: none;
  color: var(--jv-color-text-link);
  font: inherit;
  font-weight: 500;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}
</style>
