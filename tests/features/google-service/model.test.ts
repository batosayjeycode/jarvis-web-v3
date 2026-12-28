import { activeTab, GA_TABS, permittedTabs } from '@/features/google-service/model/tabs';
import { defaultScope, propertyFromQuery, scopeFromQuery, scopeParams } from '@/features/google-service/model/filters';
import { formatRate, gaDateLabel, startCase } from '@/features/google-service/model/format';
import { footerRows, numberColumn, textColumn } from '@/features/google-service/model/table';
import { PROMOTION_COLUMNS, PROMOTION_FOOTER } from '@/features/google-service/model/ecommerce';
import {
  generateProblem,
  generatorDefaults,
  generatorFromQuery,
  groupFields,
  knownKeys,
  reportColumns,
} from '@/features/google-service/model/data-generator';
import {
  appliedSaved,
  dateIn,
  endOfDayIso,
  savedQueryFilter,
  startOfDayIso,
} from '@/features/google-service/model/saved-query';

const JKT = 'Asia/Jakarta';
const field = (key: string, category = 'C', type = '') => ({ key, name: key, category, description: '', type });

describe('tabs', () => {
  it('unknown and saved-query sections open Data Generator; a forbidden tab falls back to the first permitted', () => {
    const all = permittedTabs(() => true);
    expect(activeTab(all, 'saved-query')?.key).toBe('data-generator');
    expect(activeTab(all, 'nonsense')?.key).toBe('data-generator');
    expect(activeTab(all, 'ecommerce-overview')?.key).toBe('ecommerce-overview');
    const some = permittedTabs((key) => key === 'digital-marketing.influencer-perf');
    expect(activeTab(some, '')?.key).toBe('influencer-performance');
    expect(GA_TABS.map((t) => t.action)).toEqual(['generate', 'read', 'read', 'read']);
  });
});

describe('scope', () => {
  it('defaults to the 1st of the month to today; reads legacy property JSON; refuses a reversed period', () => {
    const d = defaultScope('2026-12-28');
    expect(d).toEqual({ start: '2026-12-01', end: '2026-12-28', property: null });
    expect(propertyFromQuery('{"id":123,"name":"Web"}')).toEqual({ id: '123', name: 'Web' });
    expect(propertyFromQuery('[object Object]')).toBeNull();
    expect(scopeFromQuery({ start_date: '2026-12-10', end_date: '2026-12-01' }, d)).toMatchObject({
      start: '2026-12-01',
    });
    expect(scopeParams(d)).toBeNull();
  });
});

describe('formats', () => {
  it('reproduces legacy labels', () => {
    expect(gaDateLabel('20261205')).toBe('05-Dec-2026');
    expect(gaDateLabel('(other)')).toBe('(other)');
    expect(startCase('operating_system')).toBe('Operating System');
    expect(startCase('screenPageViews')).toBe('Screen Page Views');
    expect(startCase('pagetitle')).toBe('Pagetitle');
    expect(formatRate('3.456')).toBe('3,46');
  });

  it('footer: Subtotal over the page, Grand Total over all, CTR re-derived; nothing without rows', () => {
    const rows = [
      {
        internal_promotion_name: 'A',
        views: '100',
        clicks: '1',
        ctr: '1',
        items_purchased: '0',
        transaction_revenue: '0',
      },
      {
        internal_promotion_name: 'B',
        views: '100',
        clicks: '9',
        ctr: '9',
        items_purchased: '0',
        transaction_revenue: '0',
      },
    ];
    const [sub, grand] = footerRows(PROMOTION_COLUMNS, rows.slice(0, 1), rows, PROMOTION_FOOTER);
    expect(sub).toMatchObject({ internal_promotion_name: 'Subtotal', ctr: '1' });
    expect(grand).toMatchObject({ internal_promotion_name: 'Grand Total', clicks: '10', ctr: '5' });
    expect(footerRows([textColumn('a', 'A'), numberColumn('b', 'B')], [], [], { keys: ['b'] })).toEqual([]);
  });
});

describe('data generator', () => {
  it('reads JSON field lists from the URL and validates Generate', () => {
    const f = generatorFromQuery({ dimensions: '["date",1]', metrics: 'oops' }, generatorDefaults('2026-12-28'));
    expect(f.dimensions).toEqual(['date']);
    expect(f.metrics).toEqual([]);
    const withProp = { ...f, property: { id: '1', name: 'W' } };
    expect(generateProblem(f, true)).toBe('property');
    expect(generateProblem(withProp, true)).toBe('metric');
    expect(generateProblem({ ...withProp, metrics: ['m'], dimensions: [] }, true)).toBe('dimension');
    expect(generateProblem({ ...withProp, metrics: ['m'] }, false)).toBe('incompatible');
    expect(generateProblem({ ...withProp, metrics: ['m'] }, true)).toBeNull();
  });

  it('columns follow the metadata order; whole-number metrics are grouped', () => {
    const meta = {
      dimensions: [field('city'), field('date')],
      metrics: [field('b', 'S', 'TYPE_FLOAT'), field('a', 'U', 'TYPE_INTEGER')],
    };
    const cols = reportColumns({ dimensions: ['date', 'city'], metrics: ['a', 'b'] }, meta);
    expect(cols.map((c) => c.key)).toEqual(['city', 'date', 'b', 'a']);
    expect(cols[3]?.format?.('12345')).toBe('12.345');
    expect(cols[2]?.format?.('0.5')).toBe('0.5');
    expect(knownKeys(['a', 'gone'], meta.metrics)).toEqual(['a']);
    expect(groupFields([field('x', 'A'), field('y', 'A'), field('z', 'B')]).map((g) => g.fields.length)).toEqual([
      2, 1,
    ]);
  });
});

describe('saved queries', () => {
  it('days are Jakarta days as UTC instants; the keyword is matched as typed', () => {
    expect(startOfDayIso('2026-12-01', JKT)).toBe('2026-11-30T17:00:00.000Z');
    expect(endOfDayIso('2026-12-01', JKT)).toBe('2026-12-01T16:59:59.999Z');
    expect(dateIn('2026-11-30T17:00:00.000Z', JKT)).toBe('2026-12-01');
    expect(dateIn('not a date', JKT)).toBe('');
    const filter = savedQueryFilter(
      { start: '2026-12-01', end: '2026-12-02', property: { id: '1', name: 'W' }, keywords: ' a+b ' },
      JKT,
    );
    expect(filter?.keywords).toEqual({ $regex: 'a\\+b', $options: 'i' });
  });

  it('Apply restores the saved scope and the fields the property still has', () => {
    const q = {
      _id: 'x',
      id: 1,
      name: 'n',
      account_id: '',
      property_id: '9',
      dimensions: ['date', 'gone'],
      metrics: ['a'],
      keywords: '',
      start_date: '2026-11-30T17:00:00.000Z',
      end_date: '2026-12-01T17:00:00.000Z',
    };
    const result = appliedSaved(q, [], { dimensions: [field('date')], metrics: [field('a')] }, JKT);
    expect(result).toMatchObject({
      skipped: 1,
      filters: {
        start: '2026-12-01',
        end: '2026-12-02',
        property: { id: '9', name: '9' },
        dimensions: ['date'],
        metrics: ['a'],
      },
    });
    expect(appliedSaved({ ...q, property_id: '' }, [], { dimensions: [], metrics: [] }, JKT)).toBeNull();
  });
});
