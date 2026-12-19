import {
  Accordion,
  AppFrame,
  type DockHandle,
  DockLayout,
  type DockState,
  type DocumentItem,
  DocumentTabs,
  Ribbon,
} from '@nasaq/layout';
import type { PivotGridHandle, PivotState } from '@nasaq/pivot';
import { EmptyState, type IconName, useNasaq } from '@nasaq/ui';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { type Order, orderSource } from './data/sample';
import { type Text, useText } from './messages';
import { OrderDetails } from './order-details';
import { AnalysisPage } from './pages/analysis';
import { ComponentsPage } from './pages/components';
import { CustomersPage } from './pages/customers';
import { DashboardPage } from './pages/dashboard';
import { MovementsPage } from './pages/movements';
import { OrdersPage } from './pages/orders';
import { SalesReportPage } from './pages/sales-report';
import { type AnyGrid, buildRibbon } from './ribbon';

type PageId =
  'dashboard' | 'orders' | 'customers' | 'movements' | 'analysis' | 'report' | 'components';

/** To add a page: list it here, give it a title in messages.ts, and render it below. */
const navigation = [
  { id: 'general', label: 'groupGeneral', pages: ['dashboard'] },
  {
    id: 'sales',
    label: 'groupSales',
    pages: ['orders', 'customers', 'movements', 'analysis', 'report'],
  },
  { id: 'reference', label: 'groupReference', pages: ['components'] },
] as const satisfies { id: string; label: Parameters<Text>[0]; pages: readonly PageId[] }[];

const icons: Record<PageId, IconName> = {
  dashboard: 'chart',
  orders: 'box',
  customers: 'users',
  movements: 'table',
  analysis: 'table',
  report: 'file',
  components: 'palette',
};

const isPage = (id: string): id is PageId => id in icons;
const pageFromUrl = (): PageId => {
  const id = location.hash.slice(1);
  return isPage(id) ? id : 'dashboard';
};

export function App() {
  const t = useText();
  const nasaq = useNasaq();
  const dock = useRef<DockHandle>(null);
  const grids = useRef<Partial<Record<PageId, AnyGrid | null>>>({});
  const [open, setOpen] = useState<PageId[]>(() => [
    ...new Set<PageId>(['dashboard', pageFromUrl()]),
  ]);
  const [active, setActive] = useState<PageId | null>(pageFromUrl);
  const pivot = useRef<PivotGridHandle>(null);
  const [pivotState, setPivotState] = useState<PivotState | null>(null);
  const [showChart, setShowChart] = useState(true);
  const [order, setOrder] = useState<Order | null>(null);
  const [layout, setLayout] = useState<DockState | null>(null);
  const [report, setReport] = useState<{ orders: Order[]; filtered: boolean }>({
    orders: [],
    filtered: false,
  });

  const show = useCallback((id: PageId) => {
    setOpen((current) => (current.includes(id) ? current : [...current, id]));
    setActive(id);
  }, []);

  // The address follows the active page, so a page can be bookmarked and Back works.
  useEffect(() => {
    if (active && location.hash.slice(1) !== active) location.hash = active;
  }, [active]);
  useEffect(() => {
    const onHashChange = () => show(pageFromUrl());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [show]);

  useEffect(() => {
    void orderSource
      .load()
      .then((result) =>
        setReport((current) => (current.filtered ? current : { ...current, orders: result.data })),
      );
  }, []);

  function close(ids: string[]) {
    const rest = open.filter((id) => !ids.includes(id));
    setOpen(rest);
    if (active && ids.includes(active)) {
      // The neighbor takes over, as in any tabbed window.
      setActive(rest[Math.min(open.indexOf(active), rest.length - 1)] ?? null);
    }
  }

  async function preview() {
    const rows = await grids.current.orders?.loadAllRows();
    if (rows) setReport({ orders: rows as Order[], filtered: true });
    show('report');
  }

  const pages: Record<PageId, ReactNode> = {
    dashboard: <DashboardPage />,
    orders: (
      <OrdersPage
        ref={(grid) => {
          grids.current.orders = grid;
        }}
        onFocusedRowChange={setOrder}
      />
    ),
    customers: (
      <CustomersPage
        ref={(grid) => {
          grids.current.customers = grid;
        }}
      />
    ),
    movements: (
      <MovementsPage
        ref={(grid) => {
          grids.current.movements = grid;
        }}
      />
    ),
    analysis: <AnalysisPage ref={pivot} showChart={showChart} onStateChange={setPivotState} />,
    report: (
      <SalesReportPage
        orders={report.orders}
        scope={t(report.filtered ? 'currentFilter' : 'allOrders')}
      />
    ),
    components: <ComponentsPage />,
  };

  const documents: DocumentItem[] = open.map((id) => ({
    id,
    title: t(id),
    icon: icons[id],
    content: pages[id],
  }));
  const panelToggle = (id: string, label: string) => ({
    id,
    label,
    open: layout?.panels[id]?.open ?? true,
    toggle: () => dock.current?.toggle(id),
  });

  return (
    <AppFrame
      title={active ? `${t('title')} – ${t(active)}` : t('title')}
      logo={<img src="/favicon.svg" alt="" width={18} height={18} />}
      ribbon={
        <Ribbon
          fileMenu={[
            ...navigation.flatMap((group) =>
              group.pages.map((id) => ({
                label: t(id),
                icon: icons[id],
                onSelect: () => show(id),
              })),
            ),
            'separator',
            { label: t('resetLayout'), icon: 'refresh', onSelect: () => dock.current?.reset() },
          ]}
          pages={buildRibbon({
            t,
            nasaq,
            grid: () => (active ? (grids.current[active] ?? null) : null),
            hasGrid: active === 'orders' || active === 'customers' || active === 'movements',
            pivot:
              active === 'analysis'
                ? {
                    handle: () => pivot.current,
                    state: pivotState,
                    showChart,
                    toggleChart: () => setShowChart((current) => !current),
                  }
                : null,
            onPreview: active === 'orders' ? () => void preview() : null,
            panels: [
              panelToggle('navigation', t('navigation')),
              panelToggle('details', t('details')),
            ],
          })}
        />
      }
      statusBar={
        <>
          <span>{t('ready')}</span>
          <span>{t('sampleData')}</span>
        </>
      }
    >
      <DockLayout
        ref={dock}
        storageKey="app.dock"
        onLayoutChange={setLayout}
        defaultSizes={{ start: 210, end: 270 }}
        panels={[
          {
            id: 'navigation',
            title: t('navigation'),
            icon: 'menu',
            side: 'start',
            content: (
              <Accordion
                label={t('navigation')}
                searchable
                selected={active}
                onSelect={(id) => isPage(id) && show(id)}
                groups={navigation.map((group) => ({
                  id: group.id,
                  label: t(group.label),
                  items: group.pages.map((id) => ({ id, label: t(id), icon: icons[id] })),
                }))}
              />
            ),
          },
          {
            id: 'details',
            title: t('details'),
            icon: 'info',
            side: 'end',
            content: (
              <OrderDetails
                order={order}
                onShowCustomer={(name) => {
                  show('orders');
                  grids.current.orders?.setFilter('customer', { op: 'in', value: [name] });
                }}
              />
            ),
          },
        ]}
      >
        <DocumentTabs
          documents={documents}
          active={active}
          onActiveChange={(id) => isPage(id) && setActive(id)}
          onClose={close}
        >
          <EmptyState icon="panel" title={t('nothingOpen')} />
        </DocumentTabs>
      </DockLayout>
    </AppFrame>
  );
}
