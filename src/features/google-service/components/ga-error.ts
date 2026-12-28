// What an error state shows for a failed request.

export const statusOf = (error: unknown): number | null =>
  (error as { response?: { status?: number } } | null)?.response?.status ?? null;

/** The message of an error that has no HTTP status (e.g. an unexpected answer), else nothing. */
export const detailOf = (error: unknown): { description: string } | Record<string, never> =>
  error instanceof Error && statusOf(error) === null ? { description: error.message } : {};
