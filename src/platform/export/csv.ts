// Client-side CSV, byte-compatible with legacy (`util/table-export-csv.js` → Papa Parse 5.0.2 `unparse`,
// `util/save-file.js`). Golden-tested against Papa itself. The full export service (server exports,
// sanitising, progress) is P4-EXP-01; this covers the client CSV that analytics pages need now.

type Cell = string | number | boolean | null | undefined;

/** Papa 5.0.2 defaults: quote only when needed, double embedded quotes, rows joined by CRLF, no BOM. */
function cell(value: Cell): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  const needsQuotes =
    text.includes(',') ||
    text.includes('"') ||
    text.includes('\r') ||
    text.includes('\n') ||
    text.startsWith(' ') ||
    text.endsWith(' ') ||
    text.includes('\uFEFF');
  return needsQuotes ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: readonly (readonly Cell[])[]): string {
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

/** Legacy file name: `<name>-<yyyy-MM-dd HH:mm:ss>.csv` in the device's local time. */
export function csvFileName(name: string, now: Date = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`;
  return `${name || 'CSV download'}-${stamp}.csv`;
}

/** Saves `rows` as a CSV download. */
export function downloadCsv(rows: readonly (readonly Cell[])[], name: string, now: Date = new Date()): void {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = csvFileName(name, now);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
