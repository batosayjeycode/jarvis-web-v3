// Save part of a page as a PDF file, as legacy did (mixins/viewtable.js `onExportPdf`): html2pdf.js v0.9.2 (MIT,
// the same bundle legacy serves) draws the element with html2canvas and saves it through jsPDF. The script is
// loaded on the first export only (public/vendor/html2pdf), so pages that never export never download it.

interface Html2PdfWorker {
  set: (options: Record<string, unknown>) => Html2PdfWorker;
  from: (element: HTMLElement) => Html2PdfWorker;
  save: () => PromiseLike<void>;
}
type Html2Pdf = () => Html2PdfWorker;

export const HTML2PDF_SRC = '/vendor/html2pdf/html2pdf.bundle.min.js';

let loading: Promise<Html2Pdf> | null = null;

function loadHtml2Pdf(): Promise<Html2Pdf> {
  const ready = (window as unknown as { html2pdf?: Html2Pdf }).html2pdf;
  if (ready) return Promise.resolve(ready);
  loading ??= new Promise<Html2Pdf>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = HTML2PDF_SRC;
    script.async = true;
    script.onload = () => {
      const loaded = (window as unknown as { html2pdf?: Html2Pdf }).html2pdf;
      if (loaded) resolve(loaded);
      else reject(new Error('The PDF tool did not load.'));
    };
    script.onerror = () => {
      reject(new Error('The PDF tool could not be loaded.'));
    };
    document.head.appendChild(script);
  }).catch((e: unknown) => {
    loading = null; // a later export may try again
    throw e;
  });
  return loading;
}

/** Legacy options: A2 portrait, 10 mm margin, JPEG at half quality drawn at 2× scale, no element split. */
export const LEGACY_PDF_OPTIONS = {
  margin: 10,
  image: { type: 'jpeg', quality: 0.5 },
  html2canvas: { scale: 2 },
  jsPDF: { unit: 'mm', format: 'a2', orientation: 'portrait' },
  pagebreak: { mode: 'avoid-all', after: '.page' },
} as const;

/** Draws `element` and downloads it as `<name>.pdf`. */
export async function saveElementAsPdf(element: HTMLElement, name: string): Promise<void> {
  const html2pdf = await loadHtml2Pdf();
  await html2pdf()
    .set({ ...LEGACY_PDF_OPTIONS, filename: `${name}.pdf` })
    .from(element)
    .save();
}
