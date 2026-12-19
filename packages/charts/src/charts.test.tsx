import { NasaqProvider } from '@nasaq/ui';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { CartesianChart, KpiTile } from '.';
import { foldParts } from './part-charts';
import { niceTicks } from './scale';

describe('niceTicks', () => {
  it('gives round values that cover the data and include zero', () => {
    expect(niceTicks(0, 94)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(40, 50)).toEqual([0, 10, 20, 30, 40, 50]);
    expect(niceTicks(-30, 30)).toEqual([-40, -20, 0, 20, 40]);
    expect(niceTicks(0, 0.3)).toEqual([0, 0.1, 0.2, 0.3]);
    expect(niceTicks(0, 0)).toEqual([0, 1]);
  });
});

describe('foldParts', () => {
  it('folds the tail into one part and ignores empty ones', () => {
    const data = [9, 1, 2, 8, 3, 7, 6, 0].map((value) => ({ label: String(value), value }));
    const parts = foldParts(data, 'Other');
    expect(parts.map((part) => part.label)).toEqual(['9', '8', '7', '6', '3', 'Other']);
    expect(parts.at(-1)?.value).toBe(3);
  });
});

describe('charts', () => {
  it('offers every value as a table', async () => {
    const user = userEvent.setup();
    render(
      <NasaqProvider defaults={{ locale: 'en' }}>
        <CartesianChart
          label="Sales"
          data={[
            { month: 'Jan', sales: 1200 },
            { month: 'Feb', sales: 900 },
          ]}
          category="month"
          series={[{ field: 'sales', label: 'Sales' }]}
        />
      </NasaqProvider>,
    );
    await user.click(screen.getByLabelText('Show as table'));
    expect(screen.getByRole('row', { name: 'Jan 1,200' })).toBeTruthy();
  });

  it('announces direction in words, not only by color', () => {
    render(
      <NasaqProvider defaults={{ locale: 'en' }}>
        <KpiTile label="Cost" value={2_500_000} delta={-0.1} upIsGood={false} />
      </NasaqProvider>,
    );
    expect(screen.getByText('2.5M')).toBeTruthy();
    expect(screen.getByText('Down 10%')).toBeTruthy();
  });
});
