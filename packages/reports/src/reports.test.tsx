import { NasaqProvider } from '@nasaq/ui';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReportViewer } from '.';
import { HEIGHTS, paginate, type ReportBlock } from './paginate';

const rows = Array.from({ length: 200 }, (_, id) => ({
  id,
  city: ['Amman', 'Irbid', 'Aqaba'][id % 3] as string,
  total: id,
}));
const options = {
  height: 273,
  groupBy: ['city'],
  summary: [{ field: 'total', type: 'sum' as const }],
};
type Row = (typeof rows)[number];
const heightOf = (page: ReportBlock<Row>[]) =>
  page.reduce((sum, block) => sum + HEIGHTS[block.kind], 0);

describe('paginate', () => {
  const pages = paginate(rows, options);

  it('places every row once, and never overflows a page', () => {
    expect(pages.flat().filter((block) => block.kind === 'row')).toHaveLength(200);
    pages.forEach((page, index) => {
      const room = 273 - HEIGHTS.tableHead - HEIGHTS.footer - (index === 0 ? HEIGHTS.title : 0);
      expect(heightOf(page)).toBeLessThanOrEqual(room + 1e-6);
    });
  });

  it('never leaves a group heading alone at the end of a page', () => {
    for (let length = 1; length < 120; length++) {
      for (const page of paginate(rows.slice(0, length), options)) {
        expect(page.at(-1)?.kind).not.toBe('group');
      }
    }
  });

  it('gives one empty page for no rows', () => {
    expect(paginate([], options)).toEqual([[]]);
  });
});

describe('ReportViewer', () => {
  it('prints group and grand totals', () => {
    render(
      <NasaqProvider defaults={{ locale: 'en' }}>
        <ReportViewer
          title="Sales"
          data={rows.slice(0, 6)}
          groupBy={['city']}
          columns={[
            { field: 'id', title: 'No.' },
            { field: 'city', title: 'City' },
            { field: 'total', title: 'Total', type: 'number', summary: 'sum' },
          ]}
        />
      </NasaqProvider>,
    );
    expect(screen.getByRole('row', { name: 'Total Amman 3' })).toBeTruthy();
    expect(screen.getByRole('row', { name: 'Grand total 15' })).toBeTruthy();
  });
});
