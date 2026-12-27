// The one place that decides how main data is loaded (ADR-015, amended: progressive chunk loading).
// Every module asks this module; none reads DATA_CHUNK_SIZE itself.
//
// DATA_CHUNK_SIZE is the number of records asked for in ONE request — never the largest result a page
// can show. Search loads the first chunk and the server's total; pages beyond it load the chunks they
// need (progressive-dataset.ts). Each endpoint's own maximum (`maxLimit`) caps it further.
//
//   absent or empty        → DEFAULT_CHUNK_SIZE
//   a positive whole number → that size
//   anything else          → configuration error (never a silent default)
//   DATA_LOAD_THRESHOLD    → configuration error: it belonged to the retired Full / hybrid modes

export interface LoadingStrategy {
  /** Records per request. */
  readonly chunkSize: number;
}

export const CHUNK_SIZE_VAR = 'DATA_CHUNK_SIZE';
/** Retired with the Full / hybrid modes; still recognised so an old setting is reported, not ignored. */
export const THRESHOLD_VAR = 'DATA_LOAD_THRESHOLD';
export const DEFAULT_CHUNK_SIZE = 10_000;

export class LoadingConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid data loading configuration:\n${problems.map((p) => `- ${p}`).join('\n')}`);
    this.name = 'LoadingConfigError';
  }
}

type Parsed = { kind: 'absent' } | { kind: 'valid'; value: number } | { kind: 'invalid'; problem: string };

function parse(name: string, raw: unknown): Parsed {
  if (raw === undefined || raw === null) return { kind: 'absent' };
  const text = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : null;
  if (text === null) return { kind: 'invalid', problem: `${name} must be a positive whole number.` };
  if (text === '') return { kind: 'absent' };
  if (!/^\d+$/.test(text)) {
    return { kind: 'invalid', problem: `${name} must be a positive whole number (got "${text}").` };
  }
  const value = Number(text);
  if (value <= 0 || !Number.isSafeInteger(value)) {
    return { kind: 'invalid', problem: `${name} must be a positive whole number (got "${text}").` };
  }
  return { kind: 'valid', value };
}

/** Resolves the strategy, or throws a LoadingConfigError listing every problem. */
export function resolveLoadingStrategy(chunkSize: unknown, threshold?: unknown): LoadingStrategy {
  const c = parse(CHUNK_SIZE_VAR, chunkSize);
  const problems: string[] = [];
  if (c.kind === 'invalid') problems.push(c.problem);
  if (parse(THRESHOLD_VAR, threshold).kind !== 'absent') {
    problems.push(
      `${THRESHOLD_VAR} is no longer used: lists now load in chunks of ${CHUNK_SIZE_VAR} as pages need them (ADR-015). Remove it.`,
    );
  }
  if (problems.length > 0) throw new LoadingConfigError(problems);
  return { chunkSize: c.kind === 'valid' ? c.value : DEFAULT_CHUNK_SIZE };
}
