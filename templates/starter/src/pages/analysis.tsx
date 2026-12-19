import { CartesianChart } from '@nasaq/charts';
import { createArraySource } from '@nasaq/core';
import { DataGrid } from '@nasaq/grid';
import {
  type PivotCell,
  type PivotChartData,
  type PivotField,
  PivotGrid,
  type PivotGridHandle,
  type PivotState,
} from '@nasaq/pivot';
import { Card, Dialog } from '@nasaq/ui';
import { type Ref, useMemo, useState } from 'react';
import { type Order, orderSource, statuses } from '../data/sample';
import { type Text, useText } from '../messages';
import { orderColumns } from './orders';

const pivotFields = (t: Text): PivotField<Order>[] => [
  { field: 'category', title: t('category'), area: 'row', width: 120 },
  { field: 'product', title: t('product'), area: 'row', width: 170 },
  { field: 'date', title: t('year'), interval: 'year', area: 'column' },
  { field: 'date', title: t('quarter'), interval: 'quarter', area: 'column' },
  {
    field: 'total',
    title: t('total'),
    type: 'number',
    format: 'currency',
    area: 'data',
    width: 130,
  },
  { field: 'status', title: t('status'), options: statuses, area: 'filter' },
  { field: 'city', title: t('city'), area: 'filter' },
  { field: 'customer', title: t('customer') },
  { field: 'date', title: t('month'), interval: 'month' },
  { field: 'quantity', title: t('quantity'), type: 'number' },
  { field: 'id', title: t('orderCount'), summary: 'count', width: 90 },
  {
    field: 'total',
    id: 'averageOrder',
    title: t('averageOrder'),
    type: 'number',
    format: 'currency',
    summary: 'avg',
  },
];

export interface AnalysisPageProps {
  ref?: Ref<PivotGridHandle>;
  showChart: boolean;
  onStateChange?(state: PivotState): void;
}

export function AnalysisPage({ ref, showChart, onStateChange }: AnalysisPageProps) {
  const t = useText();
  const fields = useMemo(() => pivotFields(t), [t]);
  const [chart, setChart] = useState<PivotChartData | null>(null);
  const [cell, setCell] = useState<PivotCell<Order> | null>(null);
  return (
    <div className="analysis">
      <PivotGrid
        ref={ref}
        label={t('analysis')}
        source={orderSource}
        fields={fields}
        height="100%"
        storageKey="app.analysis"
        onCellOpen={setCell}
        onChartDataChange={setChart}
        {...(onStateChange ? { onStateChange } : {})}
      />
      {showChart && chart && (
        <Card>
          <CartesianChart
            label={t('analysis')}
            data={chart.data}
            category="category"
            series={chart.series}
            format={chart.format}
            height={170}
          />
        </Card>
      )}
      {cell && <CellRecords cell={cell} onClose={() => setCell(null)} />}
    </div>
  );
}

/** Drill-down: the orders behind one cell. */
function CellRecords({ cell, onClose }: { cell: PivotCell<Order>; onClose(): void }) {
  const t = useText();
  const source = useMemo(() => createArraySource(cell.records, { key: 'id' }), [cell]);
  const columns = useMemo(() => orderColumns(t), [t]);
  const place = [...cell.row, ...cell.column].join(' / ');
  return (
    <Dialog open size="lg" title={place || t('allOrders')} onClose={onClose}>
      <DataGrid
        label={t('orders')}
        source={source}
        columns={columns}
        height="min(460px, 60dvh)"
        groupPanel={false}
      />
    </Dialog>
  );
}
