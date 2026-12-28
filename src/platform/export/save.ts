// Saving a file the browser holds (legacy util/save-file.js).

export type ExportFormat = 'csv' | 'xlsx';

/** Legacy client file name: `<name>-<yyyy-MM-dd HH:mm:ss>.<ext>` in the device's local time. */
export function exportFileName(name: string, format: ExportFormat, now: Date = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`;
  const fallback = format === 'csv' ? 'CSV download' : 'Excel download';
  return `${name.trim() || fallback}-${stamp}.${format}`;
}

/** Starts a download of `blob` named `fileName`; the object URL is released right after. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
