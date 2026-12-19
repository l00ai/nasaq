import { describe, expect, it } from 'vitest';
import { columnLetter, createFormatter, toCsv, toXlsx } from '..';

const table = {
  columns: [
    { title: 'الاسم' },
    { title: 'Total', type: 'number' as const, numberFormat: '#,##0.00' },
    { title: 'Date', type: 'date' as const },
  ],
  rows: [
    ['=HYPERLINK("x")', -5, '2026-01-05'],
    ['a,"b" <&>\u0001', 1.5, null],
  ],
};

describe('csv', () => {
  it('neutralizes formulas in text but leaves negative numbers alone', () => {
    const [, first, second] = toCsv(table).split('\r\n');
    expect(first).toBe(`"'=HYPERLINK(""x"")",-5,2026-01-05`);
    expect(second).toBe(`"a,""b"" <&>\u0001",1.5,`);
  });
});

describe('xlsx', () => {
  it('writes typed, escaped cells', () => {
    const text = new TextDecoder().decode(toXlsx(table, { rtl: true, sheetName: 'a/b' }));
    expect(text.startsWith('PK')).toBe(true);
    expect(text).toContain('rightToLeft="1"');
    expect(text).toContain('<sheet name="a b"');
    expect(text).toContain('a,&quot;b&quot; &lt;&amp;&gt;<');
    // 2026-01-05 is serial 46027.
    expect(text).toContain('<v>46027</v>');
  });

  it('merges and freezes a head of several rows', () => {
    const text = new TextDecoder().decode(
      toXlsx({
        columns: [{ title: '' }, { title: '' }, { title: '' }],
        rows: [['a', 1, 2]],
        headRows: [
          ['', '2026', ''],
          ['City', 'Q1', 'Q2'],
        ],
        merges: [{ fromRow: 0, toRow: 0, fromColumn: 1, toColumn: 2 }],
        frozenColumns: 1,
      }),
    );
    expect(text).toContain('<mergeCell ref="B1:C1"/>');
    expect(text).toContain('xSplit="1" ySplit="2" topLeftCell="B3" activePane="bottomRight"');
    expect(text).toContain('<row r="3">');
    expect(text).not.toContain('autoFilter');
  });

  it('names columns past Z', () => {
    expect([0, 25, 26, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
  });
});

describe('formatter', () => {
  it('uses the Gregorian calendar and chosen digits for Arabic', () => {
    const latin = createFormatter({ locale: 'ar-SA', currency: 'SAR' });
    expect(latin.date('2026-01-05', { year: 'numeric' })).toContain('2026');
    expect(latin.number(1234.5)).toMatch(/1.234.5/);
    expect(createFormatter({ locale: 'ar', numberingSystem: 'arab' }).number(12)).toBe('١٢');
    expect(latin.number(null)).toBe('');
  });
});

it('writes an instant to CSV as the day it has here', () => {
  // One minute past midnight, local time: still the day before in UTC east of Greenwich.
  const instant = new Date(2026, 10, 22, 0, 1).toISOString();
  const columns = [{ title: 'Date', type: 'date' as const }];
  expect(toCsv({ columns, rows: [[instant], [null]] })).toBe('Date\r\n2026-11-22\r\n');
});
