// Golden parity: outputs of the LEGACY functions (tests/fixtures/legacy/contribution-dashboard.golden.json,
// generated from frontend/src/view/sinclair/contribution-dashboard.vue with lodash 4.17.21 and Papa 5.0.2).
import golden from '../../fixtures/legacy/contribution-dashboard.golden.json';
import {
  buildTable,
  columnLabel,
  exportRows,
  sortRows,
  type ContributionResponse,
  type HeatTone,
} from '@/features/contribution-dashboard/model/table';
import { toCsv } from '@/platform/export';

const LEGACY_TONE: Record<string, HeatTone> = {
  veryLightGreen: 'up-1',
  lightGreen: 'up-2',
  mediumGreen: 'up-3',
  darkGreen: 'up-4',
  veryLightRed: 'down-1',
  lightRed: 'down-2',
  mediumRed: 'down-3',
  darkRed: 'down-4',
};

interface GoldenCase {
  response: ContributionResponse;
  columns: { key: string; head: string }[];
  rows: Record<string, { value: string | null; color: string | null }>[];
  sorts: Record<string, string[]>;
  csv: string;
  csvSortedBySecondColumnDesc: string | null;
}
const cases = golden.cases as unknown as Record<string, GoldenCase>;

describe.each(Object.entries(cases))('legacy parity: %s', (_name, c) => {
  const table = buildTable(c.response);

  it('columns and headers', () => {
    expect(table.columns.map((col) => ({ key: col.key, head: col.label }))).toEqual(c.columns);
  });

  it('cell values and colour bands, Grand Total last', () => {
    const actual = table.rows.map((row) =>
      Object.fromEntries(
        table.columns.map((col) => {
          const cell = row.cells[col.key];
          return [col.key, { value: cell?.value ?? '', tone: cell?.tone ?? null }];
        }),
      ),
    );
    const expected = c.rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [k, { value: v.value ?? '', tone: v.color ? LEGACY_TONE[v.color] : null }]),
      ),
    );
    expect(actual).toEqual(expected);
  });

  it('every column sort, both directions', () => {
    for (const [spec, order] of Object.entries(c.sorts)) {
      const [key = '', direction] = spec.split(':');
      const sorted = sortRows(table.rows, { key, direction: direction === 'desc' ? 'desc' : 'asc' });
      expect(
        sorted.map((r) => (r.grandTotal ? 'Grand Total' : r.cells.store_alias?.value)),
        spec,
      ).toEqual(order);
    }
  });

  it('CSV bytes, unsorted and sorted', () => {
    expect(toCsv(exportRows(c.response, null))).toBe(c.csv);
    const key = buildTableKeys(c.response)[3];
    if (c.csvSortedBySecondColumnDesc !== null && key !== undefined) {
      expect(toCsv(exportRows(c.response, { key, direction: 'desc' }))).toBe(c.csvSortedBySecondColumnDesc);
    }
  });
});

function buildTableKeys(response: ContributionResponse): string[] {
  return ['store_name', 'store_alias', 'store_size', ...response.grandtotal.flatMap((g) => Object.keys(g))];
}

it('headers match lodash 4.17.21 startCase for tricky names', () => {
  for (const [key, head] of Object.entries(golden.startCase)) expect(columnLabel(key), key).toBe(head);
});

it('CSV quoting matches Papa 5.0.2', () => {
  expect(toCsv([['a', 'b c', ' x', ',y', 'q"z', 'l\nm', null, undefined, 1.5, '=SUM(1)', 'trail ', ''], ['2']])).toBe(
    golden.papa,
  );
});

it('CSV with no fetch yet still has the fixed headers and a Grand Total row', () => {
  expect(toCsv(exportRows(null, null))).toBe('Store Name,Store Alias,Size\r\nGrand Total,,');
});
