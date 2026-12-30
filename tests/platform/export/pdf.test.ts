import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as PdfModule from '@/platform/export/pdf';

type Worker = { set: ReturnType<typeof vi.fn>; from: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn> };

function fakeHtml2Pdf(): { html2pdf: () => Worker; worker: Worker } {
  const worker = {} as Worker;
  worker.set = vi.fn(() => worker);
  worker.from = vi.fn(() => worker);
  worker.save = vi.fn(() => Promise.resolve());
  return { html2pdf: () => worker, worker };
}

/** Each test gets a fresh module, so the loader's cached promise does not leak between tests. */
async function load(): Promise<typeof PdfModule> {
  vi.resetModules();
  return import('@/platform/export/pdf');
}

function scripts(): HTMLScriptElement[] {
  return [...document.head.querySelectorAll('script')].filter((s) => s.src.includes('/vendor/html2pdf/'));
}

afterEach(() => {
  delete (window as unknown as { html2pdf?: unknown }).html2pdf;
  for (const s of scripts()) s.remove();
});

describe('saveElementAsPdf', () => {
  it('loads the html2pdf script once, on the first export, then saves with the legacy options', async () => {
    const { saveElementAsPdf, HTML2PDF_SRC, LEGACY_PDF_OPTIONS } = await load();
    expect(scripts()).toHaveLength(0);
    const element = document.createElement('div');
    const done = saveElementAsPdf(element, 'soco_dashboard');
    const [script] = scripts();
    expect(must(script).getAttribute('src')).toBe(HTML2PDF_SRC);
    const { html2pdf, worker } = fakeHtml2Pdf();
    (window as unknown as { html2pdf: unknown }).html2pdf = html2pdf;
    must(script).dispatchEvent(new Event('load'));
    await done;
    expect(worker.set).toHaveBeenCalledWith({ ...LEGACY_PDF_OPTIONS, filename: 'soco_dashboard.pdf' });
    expect(worker.from).toHaveBeenCalledWith(element);
    expect(worker.save).toHaveBeenCalledTimes(1);
    await saveElementAsPdf(element, 'again');
    expect(scripts()).toHaveLength(1);
    expect(LEGACY_PDF_OPTIONS.jsPDF).toEqual({ unit: 'mm', format: 'a2', orientation: 'portrait' });
  });

  it('a script that fails to load rejects, and the next export tries again', async () => {
    const { saveElementAsPdf } = await load();
    const element = document.createElement('div');
    const first = saveElementAsPdf(element, 'x');
    must(scripts()[0]).dispatchEvent(new Event('error'));
    await expect(first).rejects.toThrow('could not be loaded');
    const second = saveElementAsPdf(element, 'x');
    expect(scripts()).toHaveLength(2);
    (window as unknown as { html2pdf: unknown }).html2pdf = fakeHtml2Pdf().html2pdf;
    must(scripts()[1]).dispatchEvent(new Event('load'));
    await expect(second).resolves.toBeUndefined();
  });
});

function must<T>(value: T | undefined | null): T {
  if (value === undefined || value === null) throw new Error('missing');
  return value;
}
