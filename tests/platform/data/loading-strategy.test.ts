// ADR-015 (amended): DATA_CHUNK_SIZE is the number of records per request, never a cap on the result.
import { DEFAULT_CHUNK_SIZE, LoadingConfigError, resolveLoadingStrategy } from '@/platform/data';
import { ConfigError, getConfig } from '@/platform/config';

const problemsOf = (chunk: unknown, threshold?: unknown): readonly string[] => {
  try {
    resolveLoadingStrategy(chunk, threshold);
  } catch (e) {
    if (e instanceof LoadingConfigError) return e.problems;
    throw e;
  }
  throw new Error('expected a configuration error');
};

describe('resolveLoadingStrategy', () => {
  it.each([undefined, null, '', '  '])('absent or empty (%j) → chunks of 10,000', (c) => {
    expect(resolveLoadingStrategy(c)).toEqual({ chunkSize: DEFAULT_CHUNK_SIZE });
    expect(DEFAULT_CHUNK_SIZE).toBe(10_000);
  });

  it.each([
    ['10000', 10_000],
    [' 5000 ', 5_000],
    [250, 250],
  ])('a positive whole number (%j) → that chunk size', (c, chunkSize) => {
    expect(resolveLoadingStrategy(c)).toEqual({ chunkSize });
  });

  it.each(['0', '-5', '1.5', 'abc', '1e4', '10,000', '99999999999999999999', true])(
    'an invalid value (%j) is an error, never a default',
    (bad) => {
      expect(problemsOf(bad)).toEqual([expect.stringContaining('DATA_CHUNK_SIZE must be a positive whole number')]);
    },
  );

  it('the retired DATA_LOAD_THRESHOLD is reported, not silently ignored', () => {
    expect(problemsOf('5000', '20000')).toEqual([
      'DATA_LOAD_THRESHOLD is no longer used: lists now load in chunks of DATA_CHUNK_SIZE as pages need them (ADR-015). Remove it.',
    ]);
    expect(resolveLoadingStrategy('5000', '')).toEqual({ chunkSize: 5_000 });
  });

  it('reports every problem at once', () => {
    expect(problemsOf('x', '1')).toHaveLength(2);
  });
});

describe('getConfig', () => {
  const base = { VITE_API_BASE_URL: 'https://api.test', VITE_SSO_BROKER_URL: 'https://sso.test/attach' };

  it('carries the resolved strategy and drops the raw variables', () => {
    expect(getConfig({ ...base }).loadingStrategy).toEqual({ chunkSize: 10_000 });
    const config = getConfig({ ...base, DATA_CHUNK_SIZE: '5000' });
    expect(config.loadingStrategy).toEqual({ chunkSize: 5_000 });
    expect(Object.keys(config)).not.toContain('DATA_CHUNK_SIZE');
  });

  it('fails start-up with a clear message listing every configuration problem', () => {
    const run = () => getConfig({ VITE_SSO_BROKER_URL: 'https://sso.test/attach', DATA_CHUNK_SIZE: '0' });
    expect(run).toThrow(ConfigError);
    expect(run).toThrow(/VITE_API_BASE_URL/);
    expect(run).toThrow(/DATA_CHUNK_SIZE must be a positive whole number/);
  });
});

describe('session.loadingStrategy', () => {
  it('exposes the strategy from the start-up config to every module', async () => {
    const { start } = await import('../../helpers/app-harness');
    const { session } = await start('/');
    expect(session.loadingStrategy()).toEqual({ chunkSize: 10_000 });
  });
});
