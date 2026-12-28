import { toXlsxRows, xlsxBlob } from '@/platform/export';

describe('client Excel', () => {
  it('types every cell explicitly: numbers stay numbers, text is sanitised, headers bold', () => {
    const rows = toXlsxRows(
      [
        ['Name', 'Count', 'Code'],
        ['=cmd', '12', '00123'],
        ['Hà Nội', 7, '-5'],
      ],
      { numericColumns: [1] },
    );
    expect(rows[0]?.[0]).toEqual({ value: 'Name', type: String, fontWeight: 'bold' });
    expect(rows[1]).toEqual([
      { value: "'=cmd", type: String },
      { value: 12, type: Number },
      { value: '00123', type: String }, // not a numeric column: leading zeros kept
    ]);
    expect(rows[2]).toEqual([
      { value: 'Hà Nội', type: String },
      { value: 7, type: Number },
      { value: '-5', type: String },
    ]);
  });

  it('empty cells stay empty', () => {
    expect(
      toXlsxRows([
        ['a', 'b'],
        [null, ''],
      ])[1],
    ).toEqual([null, null]);
  });

  it('builds a real .xlsx (zip) with the lazily loaded writer', async () => {
    const blob = await xlsxBlob([['Name'], ['A']]);
    const head = new Uint8Array(await blob.arrayBuffer()).slice(0, 2);
    expect(String.fromCharCode(...head)).toBe('PK');
  });
});
