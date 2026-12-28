import { chooseStrategy, clientFits, type ExportPlan } from '@/platform/export';
import { must } from '../../helpers/must';

const plan = (over: Partial<ExportPlan> = {}, rows = 10, complete = true): ExportPlan => ({
  fileName: 'x',
  roleKey: 'r',
  formats: ['csv', 'xlsx'],
  strategy: 'auto',
  client: { rows: () => [], rowCount: () => rows, complete: () => complete },
  server: { request: () => ({ url: '/x', params: {} }) },
  ...over,
});

describe('chooseStrategy', () => {
  it('auto: the browser while every row is loaded and within the limit', () => {
    expect(chooseStrategy(plan(), 'csv')).toBe('client');
    expect(chooseStrategy(plan({}, 100_000), 'csv')).toBe('client');
    expect(chooseStrategy(plan({}, 100_001), 'csv')).toBe('server');
    expect(chooseStrategy(plan({}, 20_001), 'xlsx')).toBe('server');
    expect(chooseStrategy(plan({}, 10, false), 'csv')).toBe('server');
  });

  it('auto honours per-menu limits and the formats the worker writes', () => {
    const custom = plan({}, 600);
    custom.client = { ...must(custom.client), maxRows: { csv: 500 } };
    expect(clientFits(custom, 'csv')).toBe(false);
    expect(chooseStrategy(custom, 'csv')).toBe('server');
    const csvWorker = plan({ server: { request: () => ({ url: '/x', params: {} }), formats: ['csv'] } }, 30_000);
    expect(chooseStrategy(csvWorker, 'xlsx')).toBe('client'); // no Excel worker: the browser after all
    expect(chooseStrategy(csvWorker, 'csv')).toBe('client');
  });

  it('an explicit strategy wins', () => {
    expect(chooseStrategy(plan({ strategy: 'server' }), 'csv')).toBe('server');
    expect(chooseStrategy(plan({ strategy: 'client' }, 1_000_000), 'csv')).toBe('client');
  });

  it('auto without a server falls back to the browser', () => {
    const { server: _server, ...noServer } = plan({}, 1_000_000);
    expect(chooseStrategy(noServer, 'csv')).toBe('client');
  });
});
