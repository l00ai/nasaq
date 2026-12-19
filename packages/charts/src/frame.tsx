import { IconButton, useMessages } from '@nasaq/ui';
import { type ReactNode, useState } from 'react';
import { chartMessages } from './messages';

/** Categorical slots in a fixed order chosen to stay apart under color blindness. */
export type ColorSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export const seriesColor = (slot: number) => `var(--nq-series-${((slot - 1) % 8) + 1})`;

export interface LegendItem {
  label: string;
  color: string;
  mark: 'rect' | 'line';
  value?: string;
}

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="nq-chart__legend">
      {items.map((item) => (
        <li key={item.label}>
          <span
            className={`nq-chart__key nq-chart__key--${item.mark}`}
            style={{ background: item.color }}
          />
          {item.label}
          {item.value && <strong>{item.value}</strong>}
        </li>
      ))}
    </ul>
  );
}

export interface ChartTable {
  head: string[];
  rows: string[][];
}

export interface ChartFrameProps {
  /** Describes the chart for screen readers and captions its table. */
  label: string;
  legend?: LegendItem[] | null;
  table: ChartTable;
  isEmpty: boolean;
  height: number;
  children: ReactNode;
}

/** Legend, empty state and the table twin that every chart carries. */
export function ChartFrame({ label, legend, table, isEmpty, height, children }: ChartFrameProps) {
  const t = useMessages(chartMessages);
  const [asTable, setAsTable] = useState(false);
  if (isEmpty) {
    return (
      <div className="nq-chart__empty" style={{ height }}>
        {t('charts.empty')}
      </div>
    );
  }
  return (
    <figure className="nq-chart" aria-label={label}>
      <div className="nq-chart__bar">
        {legend && legend.length > 1 && !asTable ? <Legend items={legend} /> : <span />}
        <IconButton
          size="sm"
          icon={asTable ? 'chart' : 'table'}
          label={t(asTable ? 'charts.showChart' : 'charts.showTable')}
          onClick={() => setAsTable((current) => !current)}
        />
      </div>
      {asTable ? (
        <div className="nq-chart__table" style={{ maxHeight: height }}>
          <table>
            <thead>
              <tr>
                {table.head.map((cell) => (
                  <th key={cell} scope="col">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row[0]}>
                  {row.map((cell, index) =>
                    index === 0 ? (
                      <th key={table.head[index]} scope="row">
                        {cell}
                      </th>
                    ) : (
                      <td key={table.head[index]}>{cell}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </figure>
  );
}
