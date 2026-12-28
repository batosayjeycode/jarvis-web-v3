// Drives the shared export dialog (app/export/ExportDialog.vue), which UiModal teleports to <body>.
import { flushPromises } from '@vue/test-utils';
import { must } from './must';

export const exportDialog = (): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find((d) => d.textContent.includes('Export data')) ??
  null;

const dialogButton = (label: string): HTMLButtonElement =>
  must(
    [...must(exportDialog(), 'export dialog').querySelectorAll('button')].find((b) => b.textContent.trim() === label),
    `dialog button ${label}`,
  );

/** Which strategy the dialog says will run ('client' or 'server'). */
export const dialogStrategy = (): string =>
  must(exportDialog()?.querySelector('[data-testid="export-strategy"]'), 'strategy note').className.includes('--server')
    ? 'server'
    : 'client';

export async function chooseFormat(format: 'csv' | 'xlsx'): Promise<void> {
  const radio = must(
    exportDialog()?.querySelector<HTMLInputElement>(`input[type="radio"][value="${format}"]`),
    `format ${format}`,
  );
  radio.checked = true;
  radio.dispatchEvent(new Event('change'));
  await flushPromises();
}

export async function setDialogField(label: string, value: string): Promise<void> {
  const dialog = must(exportDialog(), 'export dialog');
  const lab = must(
    [...dialog.querySelectorAll('label')].find((l) => l.textContent.replace(/\s+/g, ' ').trim().startsWith(label)),
    `label ${label}`,
  );
  const input = must(dialog.querySelector<HTMLInputElement>(`#${must(lab.getAttribute('for'), 'for')}`), 'input');
  input.value = value;
  input.dispatchEvent(new Event('input'));
  await flushPromises();
}

/** Presses Download in the open dialog. */
export async function confirmExport(): Promise<void> {
  dialogButton('Download').click();
  await flushPromises();
}

export const dialogError = (): string => exportDialog()?.querySelector('[role="alert"]')?.textContent.trim() ?? '';

/** A background export request (legacy onDownloadCsv): the list endpoint with the worker fields. */
export const isExportRequest = (c: { params?: unknown }): boolean =>
  Boolean((c.params as { send_to_worker?: unknown } | undefined)?.send_to_worker);

/** What jarvis-api answers when it has queued the job (CommonHelper.addToWorker). */
export const queuedExport = (file: string): { success: boolean; data: { url: string; log_id: string } } => ({
  success: true,
  data: { url: `https://s3.example.test/jarvis/${file}?X-Amz-Date=20261227T030000Z&X-Amz-Expires=3600`, log_id: 'l1' },
});

/** The text of the export tray (in the app shell). */
export const trayText = (w: { find: (s: string) => { exists: () => boolean; element: Element } }): string =>
  w.find('.export-tray').exists() ? w.find('.export-tray').element.textContent.replace(/\s+/g, ' ').trim() : '';
