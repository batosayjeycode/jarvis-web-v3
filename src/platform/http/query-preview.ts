// jarvis-api answers with SQL text instead of data when `showQuery` applies (admin debugging). v3 does not
// show query previews yet; API modules turn such an answer into this error instead of parsing it as data.
export class QueryPreviewUnsupportedError extends Error {
  constructor() {
    super('This view returned a query preview, which v3 does not show yet. Open the page in the legacy app.');
    this.name = 'QueryPreviewUnsupportedError';
  }
}

/** Throws QueryPreviewUnsupportedError when a response's `data` is SQL text. */
export function rejectQueryPreview(data: unknown): void {
  if (typeof data === 'string') throw new QueryPreviewUnsupportedError();
}
