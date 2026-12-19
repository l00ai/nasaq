import type { DataGridHandle } from '@nasaq/grid';
import type { RibbonItem, RibbonPage } from '@nasaq/layout';
import type { PivotGridHandle, PivotState } from '@nasaq/pivot';
import { accents, type NasaqContextValue, skins } from '@nasaq/ui';
import type { Text } from './messages';

// biome-ignore lint/suspicious/noExplicitAny: commands work the same for every row type
export type AnyGrid = DataGridHandle<any>;
/** What both kinds of grid can do, so one button serves either. */
type CommonCommands = Pick<
  AnyGrid,
  'refresh' | 'expandAll' | 'collapseAll' | 'clearFilter' | 'bestFit'
> & { exportTo(kind: 'xlsx' | 'csv'): void | Promise<void> };

const accentColors = {
  blue: '#2563b8',
  green: '#1c7243',
  purple: '#7a3b93',
  red: '#b23a24',
  graphite: '#4a5463',
};

export interface RibbonOptions {
  t: Text;
  /** The grid in the active document, if it has one. */
  grid(): AnyGrid | null;
  hasGrid: boolean;
  /** Present while the analysis page is active. */
  pivot: {
    handle(): PivotGridHandle | null;
    state: PivotState | null;
    showChart: boolean;
    toggleChart(): void;
  } | null;
  nasaq: NasaqContextValue;
  panels: { id: string; label: string; open: boolean; toggle(): void }[];
  onPreview: (() => void) | null;
}

/** Describes the ribbon as data. Add a button here and it appears, styled and accessible. */
export function buildRibbon(options: RibbonOptions): RibbonPage[] {
  const { t, grid, hasGrid, pivot, panels, onPreview } = options;
  const { settings, updateSettings } = options.nasaq;
  const command = (
    id: string,
    label: string,
    icon: Extract<RibbonItem, { icon: unknown }>['icon'],
    run: (target: AnyGrid) => void,
    size: 'large' | 'small' = 'large',
  ): RibbonItem => ({
    id,
    label,
    icon,
    size,
    disabled: !hasGrid,
    onClick: () => {
      const target = grid();
      if (target) run(target);
    },
  });

  /** Like `command`, for what the pivot grid can do as well. */
  const common = (
    id: string,
    label: string,
    icon: Parameters<typeof command>[2],
    run: (target: CommonCommands) => void,
    size: 'large' | 'small' = 'large',
  ): RibbonItem => ({
    id,
    label,
    icon,
    size,
    disabled: !hasGrid && !pivot,
    onClick: () => {
      const target = pivot ? pivot.handle() : grid();
      if (target) run(target);
    },
  });

  return [
    ...(pivot ? [analysisPage(t, pivot)] : []),
    {
      id: 'home',
      title: t('home'),
      groups: [
        {
          id: 'records',
          title: t('records'),
          items: [
            command('add', t('add'), 'addRow', (target) => target.addRow()),
            command('edit', t('edit'), 'pencil', (target) => target.editRow()),
            command('delete', t('remove'), 'trash', (target) => target.deleteRow()),
          ],
        },
        {
          id: 'data',
          title: t('data'),
          items: [
            common('refresh', t('refresh'), 'refresh', (target) => target.refresh()),
            command('filter', t('filterEditor'), 'filter', (target) => target.showFilterEditor()),
            common('clear', t('clearFilter'), 'close', (target) => target.clearFilter(), 'small'),
            common(
              'expand',
              t('expandAll'),
              'chevronDown',
              (target) => target.expandAll(),
              'small',
            ),
            common(
              'collapse',
              t('collapseAll'),
              'chevronUp',
              (target) => target.collapseAll(),
              'small',
            ),
          ],
        },
        {
          id: 'output',
          title: t('output'),
          items: [
            common('xlsx', t('excel'), 'table', (target) => void target.exportTo('xlsx')),
            common('csv', t('csv'), 'file', (target) => void target.exportTo('csv')),
            {
              id: 'preview',
              label: t('preview'),
              icon: 'print',
              disabled: !onPreview,
              onClick: () => onPreview?.(),
            },
          ],
        },
      ],
    },
    {
      id: 'view',
      title: t('view'),
      groups: [
        {
          id: 'panels',
          title: t('panels'),
          items: panels.map((panel) => ({
            id: panel.id,
            label: panel.label,
            icon: 'panel',
            checked: panel.open,
            onClick: panel.toggle,
          })),
        },
        {
          id: 'grid',
          title: t('grid'),
          items: [
            common('fit', t('bestFit'), 'bestFit', (target) => target.bestFit()),
            command('columns', t('columns'), 'columns', (target) => target.showColumnChooser()),
            command(
              'groupPanel',
              t('groupPanel'),
              'group',
              (target) => target.toggle('groupPanel'),
              'small',
            ),
            command(
              'findPanel',
              t('findPanel'),
              'search',
              (target) => target.toggle('findPanel'),
              'small',
            ),
            command(
              'filterRow',
              t('filterRow'),
              'filter',
              (target) => target.toggle('filterRow'),
              'small',
            ),
          ],
        },
        {
          id: 'appearance',
          title: t('appearance'),
          items: [
            {
              id: 'theme',
              label: t('theme'),
              icon: options.nasaq.resolvedTheme === 'dark' ? 'moon' : 'sun',
              items: (['light', 'dark', 'system'] as const).map((theme) => ({
                label: t(theme),
                checked: settings.theme === theme,
                onSelect: () => updateSettings({ theme }),
              })),
            },
            {
              id: 'skin',
              label: t('skin'),
              icon: 'palette',
              items: skins.map((skin) => ({
                label: t(skin),
                checked: settings.skin === skin,
                onSelect: () => updateSettings({ skin }),
              })),
            },
            {
              id: 'density',
              label: t('density'),
              icon: 'density',
              items: (['compact', 'comfortable'] as const).map((density) => ({
                label: t(density),
                checked: settings.density === density,
                onSelect: () => updateSettings({ density }),
              })),
            },
            {
              type: 'gallery',
              id: 'accent',
              label: t('accent'),
              value: settings.accent,
              options: accents.map((accent) => ({
                value: accent,
                label: t(accent),
                color: accentColors[accent],
              })),
              onValueChange: (accent) =>
                updateSettings({ accent: accent as (typeof accents)[number] }),
            },
          ],
        },
        {
          id: 'language',
          title: t('language'),
          items: [
            {
              id: 'switch',
              label: t('switchLanguage'),
              icon: 'globe',
              onClick: () => updateSettings({ locale: settings.locale === 'ar' ? 'en' : 'ar' }),
            },
          ],
        },
      ],
    },
  ];
}

/** A contextual page: it exists only while there is a pivot grid to act on. */
function analysisPage(t: Text, pivot: NonNullable<RibbonOptions['pivot']>): RibbonPage {
  const { handle, state, showChart, toggleChart } = pivot;
  const on = state?.options;
  return {
    id: 'analysis',
    title: t('analysis'),
    contextual: true,
    groups: [
      {
        id: 'layout',
        title: t('layout'),
        items: [
          {
            id: 'fieldList',
            label: t('fieldList'),
            icon: 'columns',
            checked: state?.showFieldList ?? false,
            onClick: () => handle()?.toggle('fieldList'),
          },
          {
            id: 'swap',
            label: t('swapAxes'),
            icon: 'sort',
            onClick: () => handle()?.swapAxes(),
          },
          {
            id: 'reset',
            label: t('resetFields'),
            icon: 'refresh',
            onClick: () => handle()?.reset(),
          },
        ],
      },
      {
        id: 'totals',
        title: t('totals'),
        items: [
          {
            id: 'rowTotals',
            label: t('rowTotals'),
            icon: 'sigma',
            size: 'small',
            checked: on?.rowTotals ?? true,
            onClick: () => handle()?.toggle('rowTotals'),
          },
          {
            id: 'columnTotals',
            label: t('columnTotals'),
            icon: 'sigma',
            size: 'small',
            checked: on?.columnTotals ?? true,
            onClick: () => handle()?.toggle('columnTotals'),
          },
          {
            id: 'grandTotals',
            label: t('grandTotals'),
            icon: 'sigma',
            size: 'small',
            checked: on?.rowGrandTotal ?? true,
            onClick: () => {
              handle()?.toggle('rowGrandTotal');
              handle()?.toggle('columnGrandTotal');
            },
          },
        ],
      },
      {
        id: 'chart',
        title: t('chart'),
        items: [
          {
            id: 'chart',
            label: t('chart'),
            icon: 'chart',
            checked: showChart,
            onClick: toggleChart,
          },
        ],
      },
    ],
  };
}
