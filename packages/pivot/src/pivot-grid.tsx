import {
  cumulativeOffsets,
  downloadBlob,
  indexAtOffset,
  type SummaryType,
  toCsvBlob,
  toXlsxBlob,
} from '@nasaq/core';
import {
  Alert,
  Button,
  cx,
  DragGhost,
  Icon,
  IconButton,
  type MenuEntry,
  Spinner,
  useContextMenu,
  useElementSize,
  useFormat,
  useLatest,
  useLoad,
  useMessages,
  useNasaq,
  usePointerDrag,
} from '@nasaq/ui';
import {
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { PivotContextProvider, type PivotContextValue, type PivotDrop } from './components/context';
import { FieldArea } from './components/field-area';
import { FieldList } from './components/field-list';
import { startResize } from './components/start-resize';
import { pivotMessages } from './messages';
import { type AxisHeader, expandableIds } from './model/axis';
import { pathOf } from './model/engine';
import { dimensionLabel, dimensionValue, resolveFields } from './model/fields';
import { AREAS, createState, pivotReducer, restoreState, storeState } from './model/state';
import {
  belongsTo,
  calculate,
  layoutTable,
  type TableText,
  toChartData,
  toPivotExport,
  valueKey,
} from './model/table';
import type { PivotArea, PivotDisplay, PivotGridHandle, PivotGridProps } from './types';

const ROW_FIELD_WIDTH = 140;
const DATA_WIDTH = 110;
const MIN_DATA_WIDTH = 48;
const OVERSCAN_ROWS = 6;
const OVERSCAN_COLUMNS = 2;
/** Used until the first measurement, and in environments without layout. */
const FALLBACK = { width: 1200, height: 600 };
const SUMMARIES: SummaryType[] = ['sum', 'count', 'avg', 'min', 'max'];
const DISPLAYS: PivotDisplay[] = ['value', 'percentOfRow', 'percentOfColumn', 'percentOfTotal'];

interface Point {
  row: number;
  column: number;
}

export function PivotGrid<T>(props: PivotGridProps<T>) {
  const { source, label, filter, storageKey } = props;
  const t = useMessages(pivotMessages);
  const format = useFormat();
  const { dir, settings } = useNasaq();
  const menu = useContextMenu();
  const baseId = useId();

  const fields = useMemo(() => resolveFields(props.fields), [props.fields]);
  const [state, dispatch] = useReducer(pivotReducer, null, () =>
    restoreState(createState(fields, props.fieldList ?? false), fields, storageKey),
  );
  const { onStateChange } = props;
  useEffect(() => {
    onStateChange?.(state);
    if (storageKey) storeState(storageKey, state);
  }, [state, storageKey, onStateChange]);

  // ── Data ────────────────────────────────────────────────────────────────
  const load = useLoad(source, filter ? { filter } : {});
  const text = useMemo<TableText>(
    () => ({
      yes: t('pivot.yes'),
      no: t('pivot.no'),
      blank: t('pivot.blank'),
      grandTotal: t('pivot.grandTotal'),
      quarter: (number) => t('pivot.quarter', { number }),
      total: (name) => t('pivot.total', { name }),
    }),
    [t],
  );
  const { areas, sort, summarySort, excluded, summaries, displays, collapsed, options } = state;
  const calculation = useMemo(
    () => calculate(load.data, fields, { areas, sort, summarySort, excluded, summaries, displays }),
    [load.data, fields, areas, sort, summarySort, excluded, summaries, displays],
  );
  const table = useMemo(
    () => layoutTable(calculation, { areas, collapsed, options }, format, text),
    [calculation, areas, collapsed, options, format, text],
  );
  const { rows, columns, data, rowFields, columnFields } = table;

  const latestChart = useLatest(props.onChartDataChange);
  // biome-ignore lint/correctness/useExhaustiveDependencies: collapsing does not change the chart
  useEffect(() => {
    latestChart.current?.(toChartData(table));
  }, [calculation, format, text, latestChart]);

  // ── Geometry ────────────────────────────────────────────────────────────
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [measure, size] = useElementSize<HTMLDivElement>(scroller);
  const [measureHead, headSize] = useElementSize<HTMLDivElement>();
  const rowHeight = settings.density === 'compact' ? 26 : 38;
  const measures = Math.max(1, data.length);
  const headLevels = Math.max(1, columnFields.length) + (data.length > 1 ? 1 : 0);
  const widthOf = (id: string) =>
    state.widths[id] ?? fields.find((field) => field.id === id)?.width ?? ROW_FIELD_WIDTH;
  const levelOffsets = cumulativeOffsets(
    rowFields.length > 0 ? rowFields.map((field) => widthOf(field.id)) : [ROW_FIELD_WIDTH],
    (width) => width,
  );
  const sideWidth = levelOffsets.at(-1) as number;
  const dataWidths = data.length
    ? data.map(({ field }) => state.widths[field.id] ?? field.width ?? DATA_WIDTH)
    : [DATA_WIDTH];
  const leafCount = columns.lines.length * measures;
  const dataWidthKey = dataWidths.join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: the widths are compared by value
  const leafOffsets = useMemo(
    () =>
      cumulativeOffsets(
        Array.from({ length: leafCount }, (_, leaf) => leaf),
        (leaf) => dataWidths[leaf % measures] as number,
      ),
    [leafCount, measures, dataWidthKey],
  );
  const dataWidth = leafOffsets[leafCount] as number;
  const headHeight = headSize.height || rowHeight * (headLevels + 1);

  const [scroll, setScroll] = useState({ top: 0, left: 0 });
  // Row headers stay in view while scrolling sideways, unless that leaves no room for values.
  const isSideFixed = sideWidth <= (size.width || FALLBACK.width) * 0.6;
  const inset = isSideFixed ? 0 : sideWidth;
  const view = {
    width: (size.width || FALLBACK.width) - (isSideFixed ? sideWidth : 0),
    height: (size.height || FALLBACK.height) - headHeight,
  };
  const firstRow = Math.max(0, Math.floor(scroll.top / rowHeight) - OVERSCAN_ROWS);
  const lastRow = Math.min(
    rows.lines.length,
    Math.ceil((scroll.top + view.height) / rowHeight) + OVERSCAN_ROWS,
  );
  const firstLeaf = Math.max(0, indexAtOffset(leafOffsets, scroll.left - inset) - OVERSCAN_COLUMNS);
  const lastLeaf = Math.min(
    leafCount,
    indexAtOffset(leafOffsets, scroll.left - inset + view.width) + 1 + OVERSCAN_COLUMNS,
  );
  const visibleRows = range(firstRow, lastRow);
  const visibleLeaves = range(firstLeaf, lastLeaf);
  const leafStart = (leaf: number) => leafOffsets[leaf] as number;

  // ── Cells and selection ─────────────────────────────────────────────────
  const [anchor, setAnchor] = useState<Point>({ row: 0, column: 0 });
  const [focus, setFocus] = useState<Point>({ row: 0, column: 0 });
  const clampPoint = (point: Point): Point => ({
    row: Math.max(0, Math.min(rows.lines.length - 1, point.row)),
    column: Math.max(0, Math.min(leafCount - 1, point.column)),
  });
  const active = clampPoint(focus);
  const start = clampPoint(anchor);
  const selection = {
    top: Math.min(active.row, start.row),
    bottom: Math.max(active.row, start.row),
    left: Math.min(active.column, start.column),
    right: Math.max(active.column, start.column),
  };
  const isSelected = (row: number, column: number) =>
    row >= selection.top &&
    row <= selection.bottom &&
    column >= selection.left &&
    column <= selection.right;

  function cellValue(row: number, leaf: number): number | null {
    const line = rows.lines[row];
    const column = columns.lines[Math.floor(leaf / measures)];
    return line && column ? table.valueAt(line, column, leaf % measures) : null;
  }
  function cellText(row: number, leaf: number): string {
    const value = cellValue(row, leaf);
    const formatName = data[leaf % measures]?.format;
    return value === null || !formatName ? '' : format.format(value, formatName);
  }
  const pathLabels = (line: (typeof rows.lines)[number] | undefined) =>
    line ? pathOf(line.node).map((node) => table.labelOf({ node, kind: 'value' })) : [];

  function moveTo(point: Point, extend: boolean) {
    const next = clampPoint(point);
    setFocus(next);
    if (!extend) setAnchor(next);
    const element = scroller.current;
    if (!element) return;
    const top = next.row * rowHeight;
    if (top < element.scrollTop) element.scrollTop = top;
    else if (top + rowHeight > element.scrollTop + view.height) {
      element.scrollTop = top + rowHeight - view.height;
    }
    // Right-to-left pages count horizontal scrolling in negative numbers.
    const sign = dir === 'rtl' ? -1 : 1;
    const left = Math.abs(element.scrollLeft);
    const from = leafStart(next.column) + inset;
    const to = leafStart(next.column + 1) + inset;
    if (from < left) element.scrollLeft = from * sign;
    else if (to > left + view.width) element.scrollLeft = (to - view.width) * sign;
  }

  function openCell(point: Point) {
    const row = rows.lines[point.row];
    const column = columns.lines[Math.floor(point.column / measures)];
    const item = data[point.column % measures];
    if (!props.onCellOpen || !row || !column || !item) return;
    const inRow = belongsTo(rowFields, pathOf(row.node));
    const inColumn = belongsTo(columnFields, pathOf(column.node));
    props.onCellOpen({
      row: pathLabels(row),
      column: pathLabels(column),
      data: item.field.title,
      value: cellValue(point.row, point.column),
      records: table.records.filter((record) => inRow(record) && inColumn(record)),
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    const forward = dir === 'rtl' ? -1 : 1;
    const jump = event.ctrlKey || event.metaKey;
    const page = Math.max(1, Math.floor(view.height / rowHeight) - 1);
    const { row, column } = active;
    const moves: Record<string, Point> = {
      ArrowDown: { row: row + 1, column },
      ArrowUp: { row: row - 1, column },
      ArrowRight: { row, column: column + forward },
      ArrowLeft: { row, column: column - forward },
      PageDown: { row: row + page, column },
      PageUp: { row: row - page, column },
      Home: { row: jump ? 0 : row, column: 0 },
      End: { row: jump ? rows.lines.length - 1 : row, column: leafCount - 1 },
    };
    const move = moves[event.key];
    if (move) moveTo(move, event.shiftKey);
    else if (event.key === 'Enter') openCell(active);
    else if (jump && event.code === 'KeyA') {
      setAnchor({ row: 0, column: 0 });
      setFocus({ row: rows.lines.length - 1, column: leafCount - 1 });
    } else return;
    event.preventDefault();
  }

  function onCopy(event: ClipboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    const lines = range(selection.top, selection.bottom + 1).map((row) =>
      range(selection.left, selection.right + 1)
        // Plain numbers, so a spreadsheet can calculate with what is pasted.
        .map((leaf) => cellValue(row, leaf) ?? '')
        .join('\t'),
    );
    event.clipboardData.setData('text/plain', lines.join('\n'));
    event.preventDefault();
  }

  function pointOf(event: PointerEvent): Point | null {
    const cell = (event.target as Element).closest<HTMLElement>('[data-cell]')?.dataset.cell;
    if (!cell) return null;
    const [row, column] = cell.split(':').map(Number) as [number, number];
    return { row, column };
  }

  // ── Commands ────────────────────────────────────────────────────────────
  function exportTo(kind: 'xlsx' | 'csv') {
    const name = props.exportName ?? label;
    const output = toPivotExport(table, kind === 'csv');
    downloadBlob(
      kind === 'csv'
        ? toCsvBlob(output)
        : toXlsxBlob(output, { rtl: dir === 'rtl', sheetName: name }),
      `${name}.${kind}`,
    );
  }

  function bestFit() {
    const context = document.createElement('canvas').getContext('2d');
    if (!context || !root.current) return;
    const { fontSize, fontFamily } = getComputedStyle(root.current);
    context.font = `600 ${fontSize} ${fontFamily}`;
    const measureText = (value: string) => context.measureText(value).width;
    const widths: Record<string, number> = {};
    rowFields.forEach((field, level) => {
      const labels = rows.headers
        .filter((header) => header.level === level && header.kind === 'value')
        .map((header) => measureText(table.labelOf(header)) + 40);
      widths[field.id] = Math.ceil(Math.max(measureText(field.title) + 56, ...labels));
    });
    const sampleRows = range(0, Math.min(rows.lines.length, 300));
    data.forEach(({ field }, m) => {
      let width = data.length > 1 ? measureText(field.title) + 20 : MIN_DATA_WIDTH;
      for (let leaf = m; leaf < Math.min(leafCount, 60 * measures); leaf += measures) {
        for (const row of sampleRows)
          width = Math.max(width, measureText(cellText(row, leaf)) + 18);
      }
      for (const header of columns.headers) {
        if (header.to - header.from > 1 || measures > 1) continue;
        width = Math.max(width, measureText(table.labelOf(header)) + 34);
      }
      widths[field.id] = Math.ceil(width);
    });
    dispatch({ type: 'widths', widths });
  }

  const collapseAll = () =>
    dispatch({
      type: 'collapse',
      ids: [...expandableIds(table.result.rows), ...expandableIds(table.result.columns)],
    });

  useImperativeHandle(
    props.ref,
    (): PivotGridHandle => ({
      refresh: load.reload,
      exportTo,
      expandAll: () => dispatch({ type: 'expand', ids: null }),
      collapseAll,
      clearFilter: () => dispatch({ type: 'clearFilter' }),
      swapAxes: () => dispatch({ type: 'swapAxes' }),
      toggle: (option) =>
        dispatch(option === 'fieldList' ? { type: 'fieldList' } : { type: 'option', option }),
      bestFit,
      reset: () => dispatch({ type: 'reset', state: createState(fields, state.showFieldList) }),
    }),
  );

  // ── Menus ───────────────────────────────────────────────────────────────
  const fieldListEntry: MenuEntry = {
    label: t(state.showFieldList ? 'pivot.hideFieldList' : 'pivot.showFieldList'),
    icon: 'columns',
    onSelect: () => dispatch({ type: 'fieldList' }),
  };

  function openFieldMenu(event: MouseEvent | KeyboardEvent, id: string) {
    const field = fields.find((item) => item.id === id);
    const area = AREAS.find((name) => areas[name].includes(id));
    if (!field || !area) return;
    const entries: MenuEntry[] = [];
    if (area === 'row' || area === 'column') {
      const current = sort[id] ?? field.sort ?? 'asc';
      entries.push(
        {
          label: t('pivot.sortAsc'),
          checked: current === 'asc',
          onSelect: () => dispatch({ type: 'sort', id, dir: 'asc' }),
        },
        {
          label: t('pivot.sortDesc'),
          checked: current === 'desc',
          onSelect: () => dispatch({ type: 'sort', id, dir: 'desc' }),
        },
      );
      if (summarySort[id]) {
        entries.push({
          label: t('pivot.clearSummarySort'),
          icon: 'close',
          onSelect: () => dispatch({ type: 'summarySort', id, sort: null }),
        });
      }
      const level = areas[area].indexOf(id);
      if (level < areas[area].length - 1) {
        const ids = () => expandableIds(table.result[area === 'row' ? 'rows' : 'columns'], level);
        entries.push(
          'separator',
          {
            label: t('pivot.expandAll'),
            icon: 'plus',
            onSelect: () => dispatch({ type: 'expand', ids: ids() }),
          },
          {
            label: t('pivot.collapseAll'),
            icon: 'minus',
            onSelect: () => dispatch({ type: 'collapse', ids: ids() }),
          },
        );
      }
    }
    if (area === 'data') {
      const item = data.find((entry) => entry.field.id === id);
      const available = field.type === 'number' ? SUMMARIES : (['count'] as SummaryType[]);
      entries.push(
        ...available.map((summary) => ({
          label: t(`pivot.${summary}`),
          checked: item?.type === summary,
          onSelect: () => dispatch({ type: 'summary', id, summary }),
        })),
        'separator',
        ...DISPLAYS.map((display) => ({
          label: t(`pivot.${display}`),
          checked: item?.display === display,
          onSelect: () => dispatch({ type: 'display', id, display }),
        })),
      );
    }
    entries.push(
      'separator',
      ...AREAS.filter((name) => name !== area).map(
        (name): MenuEntry => ({
          label: t('pivot.moveTo', { area: t(`pivot.${name}Area`) }),
          onSelect: () => dispatch({ type: 'move', id, area: name }),
        }),
      ),
      {
        label: t('pivot.remove'),
        icon: 'trash',
        onSelect: () => dispatch({ type: 'move', id, area: null }),
      },
      'separator',
      fieldListEntry,
    );
    menu.open(event, entries);
  }

  function openAreaMenu(event: MouseEvent | KeyboardEvent) {
    menu.open(event, [
      { label: t('pivot.refresh'), icon: 'refresh', onSelect: load.reload },
      fieldListEntry,
    ]);
  }

  function openGridMenu(event: MouseEvent) {
    const option = (name: keyof typeof options): MenuEntry => ({
      label: t(`pivot.${name}`),
      checked: options[name],
      onSelect: () => dispatch({ type: 'option', option: name }),
    });
    menu.open(event, [
      { label: t('pivot.refresh'), icon: 'refresh', onSelect: load.reload },
      { label: t('pivot.exportXlsx'), icon: 'table', onSelect: () => exportTo('xlsx') },
      { label: t('pivot.exportCsv'), icon: 'file', onSelect: () => exportTo('csv') },
      'separator',
      fieldListEntry,
      { label: t('pivot.swap'), icon: 'sort', onSelect: () => dispatch({ type: 'swapAxes' }) },
      { label: t('pivot.bestFit'), icon: 'bestFit', onSelect: bestFit },
      {
        label: t('pivot.expandAll'),
        icon: 'plus',
        onSelect: () => dispatch({ type: 'expand', ids: null }),
      },
      { label: t('pivot.collapseAll'), icon: 'minus', onSelect: collapseAll },
      'separator',
      option('rowTotals'),
      option('columnTotals'),
      option('rowGrandTotal'),
      option('columnGrandTotal'),
    ]);
  }

  /** `measure` is given when the header stands for one exact line of cells. */
  function openValueMenu(
    event: MouseEvent,
    axis: 'row' | 'column',
    header: Pick<AxisHeader, 'node' | 'expanded'>,
    measure: number | null,
  ) {
    const entries: MenuEntry[] = [];
    if (header.expanded !== null) {
      const tree = table.result[axis === 'row' ? 'rows' : 'columns'];
      const ids = () => expandableIds(tree, header.node.level);
      entries.push(
        {
          label: t(header.expanded ? 'pivot.collapse' : 'pivot.expand'),
          onSelect: () => dispatch({ type: 'toggleNode', id: header.node.id }),
        },
        'separator',
        {
          label: t('pivot.expandAll'),
          icon: 'plus',
          onSelect: () => dispatch({ type: 'expand', ids: ids() }),
        },
        {
          label: t('pivot.collapseAll'),
          icon: 'minus',
          onSelect: () => dispatch({ type: 'collapse', ids: ids() }),
        },
        'separator',
      );
    }
    const item = measure === null ? undefined : data[measure];
    if (item) {
      const by = { by: header.node.id, data: item.field.id };
      for (const field of axis === 'column' ? rowFields : columnFields) {
        const current = summarySort[field.id];
        const isCurrent = current?.by === by.by && current.data === by.data;
        entries.push({
          label: t(axis === 'column' ? 'pivot.sortByColumn' : 'pivot.sortByRow', {
            field: field.title,
          }),
          checked: isCurrent,
          onSelect: () =>
            dispatch({ type: 'summarySort', id: field.id, sort: isCurrent ? null : by }),
        });
      }
    }
    menu.open(event, entries);
  }

  // ── Dragging fields ─────────────────────────────────────────────────────
  const drag = usePointerDrag<{ id: string; title: string }, PivotDrop>({
    resolve(element, _item, point) {
      const zone = element.closest<HTMLElement>('[data-pivot-area]');
      if (!zone || !root.current?.contains(zone)) return null;
      if (zone.dataset.pivotArea === 'list') return { area: null, index: 0 };
      const isVertical = zone.dataset.orientation === 'vertical';
      const headers = [...zone.querySelectorAll('[data-pivot-field]')];
      const index = headers.findIndex((header) => {
        const box = header.getBoundingClientRect();
        if (point.y < box.top) return true;
        if (isVertical) return point.y < box.top + box.height / 2;
        if (point.y > box.bottom) return false;
        const middle = box.left + box.width / 2;
        return dir === 'rtl' ? point.x > middle : point.x < middle;
      });
      return {
        area: zone.dataset.pivotArea as PivotArea,
        index: index < 0 ? headers.length : index,
      };
    },
    onDrop: ({ id }, target) =>
      dispatch({ type: 'move', id, area: target.area, index: target.index }),
  });

  // ── Render ──────────────────────────────────────────────────────────────
  const context: PivotContextValue<T> = {
    state,
    dispatch,
    t,
    format,
    fields,
    drag,
    openFieldMenu,
    openAreaMenu,
    listValues(id) {
      const field = fields.find((item) => item.id === id);
      if (!field) return [];
      const found = new Map<string, { value: ReturnType<typeof dimensionValue>; count: number }>();
      for (const row of load.data) {
        const value = dimensionValue(field, row);
        const key = valueKey(value);
        const known = found.get(key);
        if (known) known.count++;
        else found.set(key, { value, count: 1 });
      }
      return [...found]
        .sort(([, a], [, b]) => {
          if (a.value === null || b.value === null) return a.value === null ? 1 : -1;
          return a.value < b.value ? -1 : 1;
        })
        .map(([key, { value, count }]) => ({
          key,
          count,
          label: dimensionLabel(field, value, format, text),
        }));
    },
  };

  // A new arrangement can be much smaller than the old one.
  const shape = `${rows.lines.length}:${leafCount}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the table changes size
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element) readScroll(element);
  }, [shape]);
  function readScroll(element: HTMLElement) {
    const top = Math.floor(element.scrollTop / rowHeight) * rowHeight;
    const left = Math.floor(Math.abs(element.scrollLeft) / 40) * 40;
    setScroll((current) =>
      current.top === top && current.left === left ? current : { top, left },
    );
  }

  function toggleButton(header: AxisHeader) {
    if (header.expanded === null) return null;
    return (
      <button
        type="button"
        className="nq-pivot__toggle"
        aria-expanded={header.expanded}
        aria-label={`${t(header.expanded ? 'pivot.collapse' : 'pivot.expand')}: ${table.labelOf(header)}`}
        onClick={() => dispatch({ type: 'toggleNode', id: header.node.id })}
      >
        <Icon name={header.expanded ? 'chevronDown' : 'chevronEnd'} size={13} />
      </button>
    );
  }

  const selectedCount =
    (selection.bottom - selection.top + 1) * (selection.right - selection.left + 1);
  const statistics = summarizeSelection();

  return (
    <PivotContextProvider value={context}>
      <div
        ref={root}
        className={cx('nq-pivot', !isSideFixed && 'is-side-free')}
        style={{ height: props.height ?? 560 }}
      >
        <div className="nq-pivot__main">
          <div className="nq-pivot__top">
            <FieldArea area="filter" hint={t('pivot.dropFilter')} />
            <IconButton size="sm" icon="menu" label={t('pivot.menu')} onClick={openGridMenu} />
          </div>
          {load.error && (
            <Alert
              action={
                <Button size="sm" onClick={load.reload}>
                  {t('pivot.retry')}
                </Button>
              }
            >
              {t('pivot.loadFailed', { error: load.error.message })}
            </Alert>
          )}
          <div
            ref={measure}
            role="grid"
            tabIndex={0}
            aria-label={label}
            aria-busy={load.isFetching}
            aria-multiselectable="true"
            aria-rowcount={rows.lines.length}
            aria-colcount={leafCount}
            aria-activedescendant={`${baseId}-${active.row}-${active.column}`}
            className={cx(
              'nq-pivot__scroller',
              load.isFetching && !load.isLoading && 'is-fetching',
            )}
            onScroll={(event) => readScroll(event.currentTarget)}
            onKeyDown={onKeyDown}
            onCopy={onCopy}
            onPointerDown={(event) => {
              const point = pointOf(event);
              if (!point || event.button !== 0) return;
              setFocus(point);
              if (!event.shiftKey) setAnchor(point);
            }}
            onPointerMove={(event) => {
              if (event.buttons !== 1 || event.pointerType === 'touch' || drag.drag) return;
              const point = pointOf(event);
              if (point && (point.row !== focus.row || point.column !== focus.column)) {
                setFocus(point);
              }
            }}
            onDoubleClick={() => openCell(active)}
          >
            <div
              ref={measureHead}
              className="nq-pivot__head"
              style={{
                width: `max(100%, ${sideWidth + dataWidth}px)`,
                gridTemplateColumns: `${sideWidth}px minmax(0, 1fr)`,
              }}
            >
              <FieldArea
                area="data"
                hint={t('pivot.dropData')}
                className="nq-pivot__corner nq-pivot__corner--data"
              />
              <div className="nq-pivot__column-fields">
                <div
                  style={{
                    insetInlineStart: isSideFixed ? sideWidth : 0,
                    maxWidth: Math.max(160, view.width),
                  }}
                >
                  <FieldArea area="column" hint={t('pivot.dropColumn')} />
                </div>
              </div>
              <div className="nq-pivot__corner nq-pivot__corner--row">
                <FieldArea
                  area="row"
                  hint={t('pivot.dropRow')}
                  widthOf={widthOf}
                  onResize={(id, width) => dispatch({ type: 'widths', widths: { [id]: width } })}
                />
              </div>
              <div className="nq-pivot__columns" style={{ height: headLevels * rowHeight }}>
                {columns.headers
                  .filter(
                    (header) =>
                      header.to * measures > firstLeaf && header.from * measures < lastLeaf,
                  )
                  .map((header) => {
                    const isLine = header.to - header.from === 1 && header.expanded !== true;
                    const name = table.labelOf(header);
                    const only = measures === 1 ? 0 : null;
                    return (
                      <div
                        key={header.key}
                        role="columnheader"
                        className={cx(
                          'nq-pivot__header',
                          header.kind !== 'value' && 'is-total',
                          isLine && sortedBy(header.node.id, only, 'column') && 'is-sorted',
                        )}
                        style={{
                          insetInlineStart: leafStart(header.from * measures),
                          width:
                            leafStart(header.to * measures) - leafStart(header.from * measures),
                          top: header.level * rowHeight,
                          height: header.levelSpan * rowHeight,
                        }}
                        onContextMenu={(event) =>
                          openValueMenu(event, 'column', header, isLine ? only : null)
                        }
                      >
                        <span
                          className="nq-pivot__header-label"
                          style={{ insetInlineStart: isSideFixed ? sideWidth : 0 }}
                          title={name}
                        >
                          {toggleButton(header)}
                          <span className="nq-pivot__text">{name}</span>
                        </span>
                        {isLine && measures === 1 && resizeHandle(0)}
                      </div>
                    );
                  })}
                {data.length > 1 &&
                  visibleLeaves.map((leaf) => {
                    const line = columns.lines[Math.floor(leaf / measures)];
                    const item = data[leaf % measures];
                    if (!line || !item) return null;
                    return (
                      <div
                        key={leaf}
                        role="columnheader"
                        className={cx(
                          'nq-pivot__header',
                          line.kind !== 'value' && 'is-total',
                          sortedBy(line.node.id, leaf % measures, 'column') && 'is-sorted',
                        )}
                        style={{
                          insetInlineStart: leafStart(leaf),
                          width: leafStart(leaf + 1) - leafStart(leaf),
                          top: (headLevels - 1) * rowHeight,
                          height: rowHeight,
                        }}
                        onContextMenu={(event) =>
                          openValueMenu(
                            event,
                            'column',
                            { node: line.node, expanded: null },
                            leaf % measures,
                          )
                        }
                      >
                        <span className="nq-pivot__text" title={item.field.title}>
                          {item.field.title}
                        </span>
                        {resizeHandle(leaf % measures)}
                      </div>
                    );
                  })}
              </div>
            </div>

            <div
              className="nq-pivot__body"
              style={{
                width: sideWidth + dataWidth,
                height: rows.lines.length * rowHeight,
              }}
            >
              <div className="nq-pivot__rows" style={{ width: sideWidth }}>
                {rows.headers
                  .filter((header) => header.to > firstRow && header.from < lastRow)
                  .map((header) => {
                    const isLine = header.to - header.from === 1 && header.expanded !== true;
                    const name = table.labelOf(header);
                    const endLevel = Math.min(
                      levelOffsets.length - 1,
                      header.level + header.levelSpan,
                    );
                    const only = measures === 1 ? 0 : null;
                    return (
                      <div
                        key={header.key}
                        role="rowheader"
                        className={cx(
                          'nq-pivot__header',
                          header.kind !== 'value' && 'is-total',
                          isLine && sortedBy(header.node.id, only, 'row') && 'is-sorted',
                        )}
                        style={{
                          insetInlineStart: levelOffsets[header.level],
                          width:
                            (levelOffsets[endLevel] as number) -
                            (levelOffsets[header.level] as number),
                          top: header.from * rowHeight,
                          height: (header.to - header.from) * rowHeight,
                        }}
                        onContextMenu={(event) =>
                          openValueMenu(event, 'row', header, isLine ? only : null)
                        }
                      >
                        <span
                          className="nq-pivot__header-label"
                          style={{ top: headHeight, height: rowHeight - 1 }}
                          title={name}
                        >
                          {toggleButton(header)}
                          <span className="nq-pivot__text">{name}</span>
                        </span>
                      </div>
                    );
                  })}
              </div>
              {visibleRows.map((row) => {
                const line = rows.lines[row];
                if (!line) return null;
                return (
                  <div
                    key={row}
                    role="row"
                    aria-rowindex={row + 1}
                    className="nq-pivot__line"
                    style={{ top: row * rowHeight, height: rowHeight, insetInlineStart: sideWidth }}
                  >
                    {visibleLeaves.map((leaf) => {
                      const column = columns.lines[Math.floor(leaf / measures)];
                      const value = cellText(row, leaf);
                      return (
                        <div
                          key={leaf}
                          id={`${baseId}-${row}-${leaf}`}
                          role="gridcell"
                          data-cell={`${row}:${leaf}`}
                          aria-colindex={leaf + 1}
                          aria-selected={isSelected(row, leaf)}
                          aria-label={
                            row === active.row && leaf === active.column
                              ? cellDescription(row, leaf, value)
                              : undefined
                          }
                          className={cx(
                            'nq-pivot__cell',
                            (line.kind !== 'value' || column?.kind !== 'value') && 'is-total',
                            isSelected(row, leaf) && 'is-selected',
                            row === active.row && leaf === active.column && 'is-active',
                          )}
                          style={{
                            insetInlineStart: leafStart(leaf),
                            width: leafStart(leaf + 1) - leafStart(leaf),
                          }}
                        >
                          {value}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="nq-pivot__status">
            {load.isLoading ? (
              <span role="status">
                <Spinner size={14} /> {t('pivot.loading')}
              </span>
            ) : (
              <span>{t('pivot.records', { count: format.number(table.records.length) })}</span>
            )}
            {statistics && (
              <span aria-live="polite">
                {t('pivot.sum')}: <strong>{format.number(statistics.sum)}</strong>
                {'  '}
                {t('pivot.avg')}: <strong>{format.number(statistics.average)}</strong>
                {'  '}
                {t('pivot.count')}: <strong>{format.number(statistics.count)}</strong>
              </span>
            )}
          </div>
        </div>
        {state.showFieldList && <FieldList />}
        {drag.drag && (
          <DragGhost drag={drag.drag} icon={drag.drag.target ? 'columns' : 'close'}>
            {drag.drag.item.title}
          </DragGhost>
        )}
        {menu.element}
      </div>
    </PivotContextProvider>
  );

  /** Only for several cells, and bounded: selecting everything must stay instant. */
  function summarizeSelection() {
    if (selectedCount < 2 || selectedCount > 20_000) return null;
    let sum = 0;
    let count = 0;
    for (let row = selection.top; row <= selection.bottom; row++) {
      for (let leaf = selection.left; leaf <= selection.right; leaf++) {
        const value = cellValue(row, leaf);
        if (value === null) continue;
        sum += value;
        count++;
      }
    }
    return count > 0 ? { sum, count, average: sum / count } : null;
  }

  /** Says where the active cell is, since its headers are elsewhere in the document. */
  function cellDescription(row: number, leaf: number, value: string): string {
    const places = [
      ...pathLabels(rows.lines[row]),
      ...pathLabels(columns.lines[Math.floor(leaf / measures)]),
      data[leaf % measures]?.field.title ?? '',
    ].filter(Boolean);
    return `${places.join(', ')}: ${value || text.blank}`;
  }

  function sortedBy(id: string, measure: number | null, axis: 'row' | 'column'): boolean {
    const dataId = measure === null ? undefined : data[measure]?.field.id;
    return (axis === 'column' ? rowFields : columnFields).some((field) => {
      const current = summarySort[field.id];
      return current?.by === id && current.data === dataId;
    });
  }

  function resizeHandle(measure: number) {
    const id = data[measure]?.field.id;
    const width = dataWidths[measure];
    if (!id || width === undefined) return null;
    return (
      <span
        aria-hidden="true"
        className="nq-pivot__resizer"
        onPointerDown={(event) =>
          startResize(event, width, MIN_DATA_WIDTH, (next) =>
            dispatch({ type: 'widths', widths: { [id]: next } }),
          )
        }
      />
    );
  }
}

function range(from: number, to: number): number[] {
  return Array.from({ length: Math.max(0, to - from) }, (_, index) => from + index);
}
