// Keyword search over rows in memory: every word, any column, any type, no request.
import { shallowRef } from 'vue';
import { createRowSearch, rowSearchText, searchTerms, useClientDataset } from '@/platform/data';

describe('table search', () => {
  it('splits the keyword into words, ignoring case and accents', () => {
    expect(searchTerms('  Café  LATTE ')).toEqual(['cafe', 'latte']);
    expect(searchTerms('   ')).toEqual([]);
  });

  it('reads numbers, numeric text, dates and flags the way Jarvis shows them', () => {
    const text = rowSearchText([1234567.5, '90000', '2026-12-01T10:00:00Z', true, null, { nested: ['Wardah'] }]);
    for (const part of [
      '1234567.5',
      '1.234.567,5',
      '1.234.567,50',
      '90.000',
      '2026-12-01',
      '01/dec/2026',
      'yes',
      'wardah',
    ])
      expect(text).toContain(part);
  });

  it('keeps rows holding every word, in any column, and skips the id by default', () => {
    const rows = [
      { id: '7', store: 'Sociolla Pondok Indah', city: 'Jakarta', orders: 1200 },
      { id: '8', store: 'Sociolla Kota Kasablanka', city: 'Jakarta', orders: 7 },
      { id: '9', store: 'Sociolla Paris Van Java', city: 'Bandung', orders: 300 },
    ];
    const search = createRowSearch<(typeof rows)[number]>();
    expect(search(rows, 'jakarta pondok').map((r) => r.id)).toEqual(['7']);
    expect(search(rows, '1.200').map((r) => r.id)).toEqual(['7']);
    expect(search(rows, '8')).toEqual([]); // ids are not data
    expect(search(rows, '')).toBe(rows);
  });

  it('useClientDataset: the keyword narrows total and pages, never the export rows', () => {
    const rows = shallowRef(
      Array.from({ length: 30 }, (_, i) => ({
        id: String(i),
        name: i % 3 ? `Brand ${String(i)}` : `Wardah ${String(i)}`,
      })),
    );
    const t = useClientDataset(rows);
    t.setPage(2);
    t.setKeyword('wardah');
    expect([t.total.value, t.rowCount.value, t.page.value]).toEqual([10, 30, 1]);
    expect(t.visibleRows.value.every((r) => r.name.startsWith('Wardah'))).toBe(true);
    expect(t.sortedRows.value).toHaveLength(30);
    t.resetView();
    expect([t.keyword.value, t.total.value]).toEqual(['', 30]);
  });
});
