// Footfall, NPS, Customer Satisfaction, widget switches and the Sales Summary export rows.
import { footfallChart, npsChart, satisfactionChart } from '@/features/b2c-sales/model/offline';
import { activeFromQuery, activeToQuery, WIDGETS } from '@/features/b2c-sales/model/widgets';
import { SUMMARY_HEADER_ROWS, summaryExportRows } from '@/features/b2c-sales/model/summary-export';
import type { NpsResponse } from '@/features/b2c-sales/api/sales-operation';

const DEC = { start: '2026-12-01', end: '2026-12-31' };

describe('footfallChart', () => {
  const data = {
    daily: [],
    monthly: [{ offlinestore_store_alias: 'PIM', total_entered_202612: 500, ocr_202612: '8.5' }],
    yearly: [],
  };
  it('shows store entries or OCR per store and period', () => {
    expect(footfallChart(data, 'monthly', DEC, 'footfall', 'MP')).toEqual({
      kind: 'bar',
      categories: ['PIM (Dec 2026)'],
      series: [{ name: 'Footfall (MP) MP', values: [500] }],
    });
    expect(footfallChart(data, 'monthly', DEC, 'ocr', 'MP')?.series[0]).toEqual({ name: 'OCR (%)', values: [8.5] });
    expect(footfallChart(data, 'daily', DEC, 'footfall', 'MP')).toBeNull();
  });
});

describe('npsChart', () => {
  const store = (i: number) => ({
    offlinestore_store_name: `Store ${String(i)}`,
    offlinestore_store_alias: `S${String(i)}`,
    nps_202612: String(10 * i),
    total_response_202612: String(i),
  });
  const data: NpsResponse = {
    daily: [],
    monthly: Array.from({ length: 10 }, (_, i) => store(i + 1)),
    yearly: [],
    satisfaction: [],
  };

  it('shows the 8 stores with the most responses, one line each', () => {
    const chart = npsChart(data, 'monthly', DEC, '');
    expect(chart.matching).toBe(10);
    expect(chart.spec?.kind).toBe('line');
    expect(chart.spec?.series).toHaveLength(8);
    expect(chart.spec?.series[0]).toEqual({ name: 'Store 10 (S10)', values: [100] });
  });

  it('searches store names and aliases from 3 characters', () => {
    expect(npsChart(data, 'monthly', DEC, 's1').matching).toBe(10); // too short: no search
    expect(npsChart(data, 'monthly', DEC, 'Store 1').spec?.series.map((s) => s.name)).toEqual([
      'Store 10 (S10)',
      'Store 1 (S1)',
    ]);
    expect(npsChart(data, 'monthly', DEC, 'nothing')).toEqual({ spec: null, matching: 0 });
  });
});

describe('satisfactionChart', () => {
  it('orders the ratings from Very Happy to Very Angry', () => {
    const base: NpsResponse = { daily: [], monthly: [], yearly: [], satisfaction: [] };
    expect(
      satisfactionChart({
        ...base,
        satisfaction: [
          { rating: 'angry', responses: 2 },
          { rating: 'very happy', responses: 9 },
        ],
      }),
    ).toEqual({
      kind: 'pie',
      categories: ['Very Happy', 'Happy', 'Neutral', 'Angry', 'Very Angry'],
      series: [{ name: 'Responses', values: [9, 0, 0, 2, 0] }],
    });
    expect(satisfactionChart(base)).toBeNull();
  });
});

describe('widget switches', () => {
  it('shows every widget unless the URL lists the active ones', () => {
    expect(activeFromQuery(undefined).size).toBe(WIDGETS.length);
    expect([...activeFromQuery(['nps', 'top_sales', 'unknown'])]).toEqual(['nps', 'top_sales']);
    expect(activeFromQuery('nope').size).toBe(WIDGETS.length);
    expect(activeToQuery(new Set(WIDGETS.map((w) => w.key)))).toBeUndefined();
    expect(activeToQuery(new Set(['top_sales', 'sales_summary']))).toEqual(['sales_summary', 'top_sales']);
  });
});

describe('summaryExportRows', () => {
  it('writes the information block, every row and a Total row, without No or Subtotal', () => {
    const rows = summaryExportRows({
      columns: [
        { key: 'order_source', label: 'Platform', format: 'text', sortable: true, label_column: true },
        { key: 'order', label: 'Order', format: 'count', sortable: true },
        { key: 'net_revenue_growth', label: 'Growth', format: 'percent', sortable: true },
      ],
      rows: [{ id: '1', cells: { order_source: 'shopee', order: 12, net_revenue_growth: 3.456 } }],
      grandTotal: { order: 40, net_revenue_growth: 1.2 },
      start: '2026-12-01',
      end: '2026-12-31',
      groupByLabels: ['Business Unit', 'Platform'],
      filterText: 'Value Type: Gross',
      link: 'https://jarvis.test/x',
    });
    expect(rows.slice(0, SUMMARY_HEADER_ROWS)).toEqual([
      ['Sales Summary'],
      ['Start Date', '01/Dec/2026'],
      ['End Date', '31/Dec/2026'],
      ['Group By', 'Business Unit >> Platform'],
      ['Filter', 'Value Type: Gross'],
      ['Jarvis Link', 'https://jarvis.test/x'],
      [],
      ['Platform', 'Order', 'Growth'],
    ]);
    expect(rows.slice(SUMMARY_HEADER_ROWS)).toEqual([
      ['shopee', 12, 3.46],
      ['Total', 40, 1.2],
    ]);
  });
});
