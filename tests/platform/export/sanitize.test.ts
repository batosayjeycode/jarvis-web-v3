import { csvBlob, sanitizeCell, toCsv } from '@/platform/export';

describe('sanitizeCell (P4-EXP-01 formula injection)', () => {
  it.each(['=SUM(A1:A9)', '+cmd|calc', '-2+3', '@SUM(1)', '\tx', '\rx', '=HYPERLINK("http://x")'])(
    'prefixes %j with a quote',
    (value) => {
      expect(sanitizeCell(value)).toBe(`'${value}`);
    },
  );

  it.each(['-12', '-12.5', '-1,234.56', '-1.234,56', '+3', '-Rp 1.000', '-$12', '-12%', '- 5'])(
    'leaves the number-like %j alone',
    (value) => {
      expect(sanitizeCell(value)).toBe(value);
    },
  );

  it('leaves numbers, empty cells, ordinary and Vietnamese text alone', () => {
    expect(sanitizeCell(-12)).toBe(-12);
    expect(sanitizeCell(null)).toBeNull();
    expect(sanitizeCell(undefined)).toBeUndefined();
    expect(sanitizeCell('Sữa rửa mặt – Hà Nội')).toBe('Sữa rửa mặt – Hà Nội');
    expect(sanitizeCell('a=b')).toBe('a=b');
  });

  it('the saved CSV is sanitised; toCsv itself stays byte-identical to legacy Papa', async () => {
    const rows = [
      ['Name', 'Value'],
      ['=1+1', '-5'],
      ['Đà Nẵng', 'x,y'],
    ];
    expect(toCsv(rows)).toBe('Name,Value\r\n=1+1,-5\r\nĐà Nẵng,"x,y"');
    expect(await csvBlob(rows).text()).toBe('Name,Value\r\n\'=1+1,-5\r\nĐà Nẵng,"x,y"');
  });
});
