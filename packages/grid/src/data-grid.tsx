import {
  combineFilters,
  cumulativeOffsets,
  downloadBlob,
  getValue,
  indexAtOffset,
  type LoadOptions,
  type RowKey,
  type SummaryType,
  summaryKey,
  toCsvBlob,
  toXlsxBlob,
} from '@nasaq/core';
import {
  Alert,
  Button,
  cx,
  DragGhost,
  EmptyState,
  Icon,
  type MenuEntry,
  Spinner,
  useConfirm,
  useContextMenu,
  useElementSize,
  useFormat,
  useLatest,
  useLoad,
  useMessages,
  useNasaq,
  useToast,
} from '@nasaq/ui';
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { Cell } from './components/cell';
import { useColumnDrag } from './components/column-drag';
import { type GridApi, GridContextProvider, type GridContextValue } from './components/context';
import { DetailRow } from './components/detail-row';
import { EditDialog } from './components/edit-dialog';
import { FilterEditor } from './components/filter-editor';
import { Header } from './components/header';
import { Navigator, type NavigatorProps } from './components/navigator';
import { Pager } from './components/pager';
import { ColumnChooser, FilterPanel, TopPanel } from './components/panels';
import { type DraggedRow, useRowDrag } from './components/row-drag';
import { DataRow, EditRow, formatSummary, GroupRow, LoadingRow } from './components/rows';
import { useFieldCapabilities } from './components/use-field-capabilities';
import { useRemoteRows } from './components/use-remote-rows';
import { gridMessages } from './messages';
import { bestFitWidths } from './model/best-fit';
import { layoutColumns, orderColumns, resolveColumns } from './model/columns';
import { formatValue, toExportTable } from './model/display';
import { draftChanges, isEditable } from './model/edit';
import {
  buildFilter,
  buildQuery,
  splitFilter,
  summariesOf,
  summaryOf,
  summaryRequest,
} from './model/query';
import { rowOrder } from './model/row-order';
import { buildRows, type Expansion, type GridRowModel } from './model/rows';
import { createState, gridReducer, writeState } from './model/state';
import { distinctValues } from './model/values';
import type { DataGridHandle, DataGridProps, EditingOptions, RowPlace } from './types';

const OVERSCAN = 6;
/** Used until the first measurement, and in environments without layout. */
const FALLBACK_HEIGHT = 600;
const PAGE_SIZES = [10, 20, 50, 100];
/** Matches the usual desktop limit; a detail shorter than this takes only what it needs. */
const DETAIL_MAX_HEIGHT = 350;
/** Holds the place of a detail until its content has been measured. */
const DETAIL_ESTIMATE = 160;
/** Longer lists are narrowed by a rule instead of being ticked one by one. */
const MAX_VALUES = 1000;
const NO_DETAILS: ReadonlySet<string> = new Set();
const ALL_EXPANDED: Expansion = { byDefault: true, flipped: new Set() };
const ALL_COLLAPSED: Expansion = { byDefault: false, flipped: new Set() };
const SUMMARY_TYPES: SummaryType[] = ['sum', 'min', 'max', 'count', 'avg'];

/** Remembers a row by identity, because its index moves as rows open, sort and change. */
interface Cursor {
  row: number;
  id?: string | undefined;
}

interface EditState<T> {
  row: T | null;
  initial: Partial<T>;
  columnId?: string | undefined;
  typed?: string | undefined;
}

export function DataGrid<T>(props: DataGridProps<T>) {
  const { source, label, selectable = false, groupable = true } = props;
  const t = useMessages(gridMessages);
  const format = useFormat();
  const { dir, settings } = useNasaq();
  const confirm = useConfirm();
  const toast = useToast();
  const menu = useContextMenu();

  const capabilities = useFieldCapabilities(source);
  const columns = useMemo(() => {
    const resolved = resolveColumns(props.columns, capabilities);
    return groupable ? resolved : resolved.map((column) => ({ ...column, groupable: false }));
  }, [props.columns, capabilities, groupable]);
  const [state, dispatch] = useReducer(gridReducer, null, () => createState(props, columns));
  const { storageKey } = props;
  useEffect(() => {
    if (storageKey) writeState(storageKey, state);
  }, [storageKey, state]);
  const latestStateChange = useLatest(props.onStateChange);
  useEffect(() => {
    latestStateChange.current?.(state);
  }, [state, latestStateChange]);
  const canCompound = source.capabilities?.compoundFilter !== false;
  const canMultiSort = source.capabilities?.multiSort !== false;

  // ── Data ────────────────────────────────────────────────────────────────
  // Groups are built from complete data, so grouping turns paging off.
  const paging = props.pageSize !== undefined && state.groups.length === 0;
  const query = useMemo(() => buildQuery(state, columns, paging), [state, columns, paging]);
  // A source that computes by itself is asked for totals here, and for rows as they come
  // into view. Pages are small enough to be loaded whole.
  const isRemote = source.capabilities?.remote === true && !paging;
  const totalsQuery = useMemo<LoadOptions>(() => {
    const { sort: _sort, ...rest } = query;
    return { ...rest, skip: 0, take: 0 };
  }, [query]);
  const load = useLoad(source, isRemote ? totalsQuery : query);
  const { totalCount } = load;
  const filter = useMemo(() => buildFilter(state, columns), [state, columns]);
  const isFiltered = Boolean(state.search) || (state.filterEnabled && filter !== undefined);

  useEffect(() => {
    if (!paging || load.isFetching) return;
    const lastPage = Math.max(0, Math.ceil(totalCount / state.pageSize) - 1);
    if (state.page > lastPage) dispatch({ type: 'page', page: lastPage });
  }, [paging, load.isFetching, totalCount, state.page, state.pageSize]);

  async function loadEverything(changes: Partial<LoadOptions> = {}): Promise<T[]> {
    const { skip: _skip, take: _take, summary: _summary, ...everything } = query;
    const result = await source.load({ ...everything, ...changes });
    return result.data;
  }

  // ── Rows ────────────────────────────────────────────────────────────────
  const [expansion, setExpansion] = useState<Expansion>(
    // Opening every group would fetch everything; a server list starts closed.
    source.capabilities?.remote ? ALL_COLLAPSED : ALL_EXPANDED,
  );
  const { detail } = props;
  const [openDetails, setOpenDetails] = useState(NO_DETAILS);
  const summary = useMemo(() => summariesOf(columns, state), [columns, state]);
  const remote = useRemoteRows({
    source,
    enabled: isRemote,
    query: {
      groups: state.groups,
      sort: state.sort,
      summary,
      filter: query.filter,
      search: query.search,
    },
    expansion,
    openDetails,
  });
  const localRows = useMemo(
    () =>
      isRemote
        ? []
        : buildRows(load.data, {
            source,
            groups: state.groups,
            sort: state.sort,
            summary,
            expansion,
            openDetails,
          }),
    [isRemote, load.data, source, state, summary, expansion, openDetails],
  );
  const rows = isRemote ? remote.rows : localRows;
  /** Rows that are here, whichever way they came. */
  const data = useMemo(
    () => (isRemote ? rows.flatMap((row) => (row.kind === 'data' ? row.row : [])) : load.data),
    [isRemote, rows, load.data],
  );
  const isLoading = isRemote ? remote.isLoading : load.isLoading;
  const isFetching = load.isFetching || remote.isFetching;
  const loadError = load.error ?? remote.error;
  function reload() {
    load.reload();
    if (isRemote) remote.reload();
  }

  // ── Selection ───────────────────────────────────────────────────────────
  const [internalKeys, setInternalKeys] = useState<readonly RowKey[]>([]);
  const selectedKeys = props.selectedKeys ?? internalKeys;
  const selection = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const lastToggled = useRef(0);
  const shownKeys = useMemo(() => data.map((row) => source.keyOf(row)), [data, source]);
  const shownSelected = shownKeys.filter((key) => selection.has(key)).length;

  function select(keys: RowKey[]) {
    setInternalKeys(keys);
    props.onSelectionChange?.(keys);
  }

  // On a server, rows that were never fetched count as well.
  const isEveryRowSelected = isRemote
    ? selection.size >= totalCount
    : shownSelected === shownKeys.length;
  const isAnyRowSelected = isRemote ? selection.size > 0 : shownSelected > 0;
  const allSelected = isAnyRowSelected ? isEveryRowSelected || ('some' as const) : false;

  async function selectAll(selected: boolean) {
    let keys = shownKeys;
    if (isRemote) {
      try {
        keys = (await loadEverything()).map((row) => source.keyOf(row));
      } catch (error) {
        toast(messageOf(error), { tone: 'danger' });
        return;
      }
    }
    const shown = new Set(keys);
    const others = selectedKeys.filter((key) => !shown.has(key));
    select(selected ? [...others, ...keys] : others);
  }

  // ── Layout and virtualization ───────────────────────────────────────────
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const corner = useRef<HTMLButtonElement>(null);
  const findInput = useRef<HTMLDivElement>(null);
  const [measure, size] = useElementSize<HTMLDivElement>(scroller);
  const autoWidth = props.autoWidth ?? true;
  const hasDetail = Boolean(detail?.views.length);
  const layout = useMemo(
    () =>
      layoutColumns(columns, state, {
        viewport: size.width,
        selectable,
        expandable: hasDetail,
        autoWidth,
      }),
    [columns, state, size.width, selectable, hasDetail, autoWidth],
  );
  const totalWidth = layout.reduce((sum, item) => sum + item.width, 0);
  const rowHeight = settings.density === 'compact' ? 28 : 38;
  const [detailHeights, setDetailHeights] = useState<Readonly<Record<string, number>>>({});
  const setDetailHeight = useCallback((id: string, height: number) => {
    setDetailHeights((current) =>
      current[id] === height ? current : { ...current, [id]: height },
    );
  }, []);
  const offsets = useMemo(
    () =>
      cumulativeOffsets(rows, (row) =>
        row.kind === 'detail' ? (detailHeights[row.id] ?? DETAIL_ESTIMATE) : rowHeight,
      ),
    [rows, rowHeight, detailHeights],
  );
  const bodyHeight = offsets[rows.length] as number;
  const viewHeight = size.height || FALLBACK_HEIGHT;
  // Rounded to a row, so that scrolling within one does not render anything.
  const [scrollTop, setScrollTop] = useState(0);
  const visibleTop = Math.max(0, Math.min(scrollTop, bodyHeight - viewHeight));
  const start = Math.max(0, indexAtOffset(offsets, visibleTop) - OVERSCAN);
  const end = Math.min(rows.length, indexAtOffset(offsets, visibleTop + viewHeight) + 2 + OVERSCAN);
  const headerRows = state.showFilterRow ? 2 : 1;
  useEffect(() => {
    if (isRemote) remote.ensure(start, end);
  });

  const queryKey = JSON.stringify(query);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new query starts from the top
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [queryKey]);

  // ── Focused record ──────────────────────────────────────────────────────
  const firstDataColumn = Math.max(
    0,
    layout.findIndex((item) => item.kind === 'data'),
  );
  const [active, setActive] = useState<Cursor & { col: number | null }>({ row: 0, col: null });
  const pendingFocus = useRef(false);
  const locate = (cursor: Cursor): number => {
    if (cursor.row < 0) return -1;
    if (cursor.id !== undefined && rows[cursor.row]?.id !== cursor.id) {
      const found = rows.findIndex((row) => row.id === cursor.id);
      if (found >= 0) return found;
    }
    // The row is gone: stay at the same place, on a record rather than inside a detail.
    const nearest = Math.min(cursor.row, rows.length - 1);
    return rows[nearest]?.kind === 'detail' ? nearest - 1 : nearest;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: `locate` only reads rows
  const activeRow = useMemo(() => locate(active), [rows, active]);
  const activeCol = Math.min(active.col ?? firstDataColumn, layout.length - 1);
  // When the active row is scrolled away, the first rendered one takes its place in Tab order.
  const isActiveRendered = activeRow === -1 || (activeRow >= start && activeRow < end);
  const tabRow = isActiveRendered ? activeRow : rows[start]?.kind === 'detail' ? start + 1 : start;
  // Visiting the headers does not change which record is current.
  const [record, setRecord] = useState<Cursor>({ row: 0 });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `locate` only reads rows
  const recordRow = useMemo(() => locate(record), [rows, record]);
  const focusedModel = rows[recordRow];
  const focusedRow = focusedModel?.kind === 'data' ? focusedModel.row : null;
  const { onFocusedRowChange } = props;
  const latestFocusedChange = useLatest(onFocusedRowChange);
  useEffect(() => {
    latestFocusedChange.current?.(focusedRow);
  }, [focusedRow, latestFocusedChange]);

  const latestRowsChange = useLatest(props.onRowsChange);
  useEffect(() => {
    latestRowsChange.current?.([...data]);
  }, [data, latestRowsChange]);

  const { focusedKey } = props;
  const appliedKey = useRef<RowKey | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: follows the key, not the scrolling
  useEffect(() => {
    if (focusedKey === undefined || focusedKey === null) {
      appliedKey.current = null;
      return;
    }
    if (appliedKey.current === focusedKey) return;
    // Until the row arrives there is nothing to move to; the next rows try again.
    const row = rows.findIndex((item) => item.kind === 'data' && item.key === focusedKey);
    if (row < 0) return;
    appliedKey.current = focusedKey;
    if (row === recordRow) return;
    const cursor = { row, id: rows[row]?.id };
    setRecord(cursor);
    setActive((current) => ({ ...cursor, col: current.col }));
    const element = scroller.current;
    const top = offsets[row] as number;
    const room = viewHeight - headHeight - footHeight;
    if (!element) return;
    if (top < element.scrollTop) element.scrollTop = top;
    else if (top + rowHeight > element.scrollTop + room) {
      element.scrollTop = top + rowHeight - room;
    }
  }, [focusedKey, rows]);

  // ── Editing ─────────────────────────────────────────────────────────────
  const editing: EditingOptions<T> | null =
    props.editing === true ? {} : props.editing ? props.editing : null;
  const mode = editing?.mode ?? 'cell';
  const startsOnDoubleClick = mode === 'cell' && editing?.startOn === 'doubleClick';
  const [edit, setEdit] = useState<EditState<T> | null>(null);
  const editGuard = useRef<(() => Promise<boolean>) | null>(null);
  const allows = (rule: boolean | ((row: T) => boolean) | undefined, row: T) =>
    typeof rule === 'function' ? rule(row) : (rule ?? true);
  const canAdd = Boolean(editing && (editing.allowAdd ?? true) && source.insert);
  const canUpdate = (row: T) =>
    Boolean(editing && source.update && allows(editing.allowUpdate, row));
  const canDelete = (row: T) =>
    Boolean(editing && source.remove && allows(editing.allowDelete, row));

  /** Finishes the row in progress first; an invalid one keeps the focus. */
  async function beginEdit(next: EditState<T>) {
    if (editGuard.current && !(await editGuard.current())) return;
    setEdit(next);
  }

  const startEdit = (row: T, columnId?: string, typed?: string) =>
    void beginEdit({ row, initial: row, columnId, typed });

  const addRow = () => void beginEdit({ row: null, initial: editing?.newRow?.() ?? {} });

  async function removeRow(row: T) {
    const message = editing?.deleteMessage ?? t('grid.deleteMessage');
    const accepted = await confirm({
      title: t('grid.deleteTitle'),
      message: typeof message === 'function' ? message(row) : message,
      confirmLabel: t('grid.delete'),
      danger: true,
    });
    if (!accepted) return;
    const key = source.keyOf(row);
    try {
      await source.remove?.(key);
      if (selection.has(key)) select(selectedKeys.filter((item) => item !== key));
    } catch (error) {
      toast(t('grid.deleteFailed', { error: messageOf(error) }), { tone: 'danger' });
    }
  }

  // ── Moving rows ─────────────────────────────────────────────────────────
  const { reordering } = props;
  const isInOwnOrder =
    state.groups.length === 0 &&
    JSON.stringify(state.sort) === JSON.stringify(props.defaultSort ?? []);
  const canMove = (row: T) =>
    Boolean(reordering && isInOwnOrder && allows(reordering.allowMove, row));
  const [movingId, setMovingId] = useState<string | null>(null);
  const order = () => rowOrder(rows, reordering?.parentOf);
  const indexOf = (id: string) => rows.findIndex((row) => row.id === id);

  async function moveRow({ row, id }: DraggedRow<T>, target: T, place: RowPlace) {
    setMovingId(id);
    try {
      await reordering?.onMove(row, target, place);
      reload();
    } catch (error) {
      toast(messageOf(error), { tone: 'danger' });
    } finally {
      setMovingId(null);
    }
  }

  /** "Move up" and "Move down": the way to it without dragging. */
  function moveEntries(row: T): MenuEntry[] {
    if (!canMove(row)) return [];
    const key = source.keyOf(row);
    const from = rows.findIndex((item) => item.kind === 'data' && item.key === key);
    const model = rows[from];
    if (!model) return [];
    const { neighbour } = order();
    return ([-1, 1] as const).map((step) => {
      const target = rows[neighbour(from, step)];
      return {
        label: t(step < 0 ? 'grid.moveUp' : 'grid.moveDown'),
        icon: step < 0 ? 'arrowUp' : 'arrowDown',
        disabled: target?.kind !== 'data',
        onSelect: () => {
          if (target?.kind !== 'data') return;
          void moveRow({ row, id: model.id }, target.row, step < 0 ? 'before' : 'after');
        },
      };
    });
  }

  /** Flips a check box, or opens the editor of any other cell. */
  function activateCell(row: T, columnId: string) {
    const column = columns.find((item) => item.id === columnId);
    if (mode !== 'cell' || !column || !isEditable(column, row) || !canUpdate(row)) return;
    if (column.type === 'boolean' && !column.editor && !column.options) {
      void toggleBoolean(row, column.field);
    } else startEdit(row, columnId);
  }

  // ── Stable callbacks for memoized rows ──────────────────────────────────
  const handlers: GridApi<T> = {
    dispatch,
    toggleRow(key, index, range) {
      const next = new Set(selection);
      const on = !selection.has(key);
      const from = range ? Math.min(lastToggled.current, index) : index;
      const to = range ? Math.max(lastToggled.current, index) : index;
      for (const row of rows.slice(from, to + 1)) {
        if (row.kind !== 'data') continue;
        if (on) next.add(row.key);
        else next.delete(row.key);
      }
      lastToggled.current = index;
      select([...next]);
    },
    toggleGroup(id) {
      setExpansion((current) => {
        const flipped = new Set(current.flipped);
        if (!flipped.delete(id)) flipped.add(id);
        return { ...current, flipped };
      });
    },
    toggleDetail(id) {
      setOpenDetails((current) => {
        const next = new Set(detail?.single && !current.has(id) ? [] : current);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    },
    clickCell(row, columnId) {
      if (!canUpdate(row) || startsOnDoubleClick) props.onRowClick?.(row);
      else activateCell(row, columnId);
    },
    openRow(row, columnId) {
      if (!canUpdate(row)) props.onRowOpen?.(row);
      else if (mode === 'popup') startEdit(row);
      else if (startsOnDoubleClick && columnId) activateCell(row, columnId);
    },
    stopEdit(refocus) {
      setEdit(null);
      if (refocus) pendingFocus.current = true;
    },
    async save(original, draft, refocus) {
      if (original === null) {
        await source.insert?.({ ...edit?.initial, ...draftChanges<T>(null, draft) });
      } else {
        const changes = draftChanges<T>(original as Partial<T>, draft);
        if (Object.keys(changes).length > 0) {
          await source.update?.(source.keyOf(original), changes);
        }
      }
      handlers.stopEdit(refocus);
    },
    setEditGuard(guard) {
      editGuard.current = guard;
    },
    openRowMenu(event, row) {
      const entries: MenuEntry[] = [
        ...(props.rowMenu?.(row) ?? []),
        'separator',
        ...moveEntries(row),
        'separator',
      ];
      if (canUpdate(row)) {
        entries.push({
          label: t('grid.edit'),
          icon: 'pencil',
          shortcut: 'F2',
          onSelect: () => startEdit(row),
        });
      }
      if (canDelete(row)) {
        entries.push({
          label: t('grid.delete'),
          icon: 'trash',
          danger: true,
          shortcut: 'Ctrl+Del',
          onSelect: () => void removeRow(row),
        });
      }
      // With nothing of ours to offer, the browser's own menu is more useful.
      if (entries.some((entry) => entry !== 'separator')) menu.open(event, entries);
    },
    startRowDrag(event, row, id) {
      rowDrag.start(event, { row, id });
    },
  };

  async function toggleBoolean(row: T, field: string) {
    try {
      const changes = draftChanges<T>(row as Partial<T>, {
        [field]: !(row as Record<string, unknown>)[field],
      });
      await source.update?.(source.keyOf(row), changes);
    } catch (error) {
      toast(messageOf(error), { tone: 'danger' });
    }
  }

  const latest = useLatest(handlers);
  const api = useMemo<GridApi<T>>(
    () => ({
      dispatch,
      toggleRow: (...args) => latest.current.toggleRow(...args),
      toggleGroup: (id) => latest.current.toggleGroup(id),
      toggleDetail: (id) => latest.current.toggleDetail(id),
      clickCell: (...args) => latest.current.clickCell(...args),
      openRow: (...args) => latest.current.openRow(...args),
      stopEdit: (refocus) => latest.current.stopEdit(refocus),
      save: (...args) => latest.current.save(...args),
      setEditGuard: (guard) => latest.current.setEditGuard(guard),
      openRowMenu: (...args) => latest.current.openRowMenu(...args),
      startRowDrag: (...args) => latest.current.startRowDrag(...args),
    }),
    [latest],
  );

  // ── Keyboard ────────────────────────────────────────────────────────────
  useLayoutEffect(() => {
    if (!pendingFocus.current || edit) return;
    const model = rows[activeRow];
    const nav = `${activeRow}:${model?.kind === 'data' ? activeCol : 0}`;
    // Detail grids number their cells the same way, so only this grid's own cell will do.
    const target = [
      ...(scroller.current?.querySelectorAll<HTMLElement>(`[data-nav="${nav}"]`) ?? []),
    ].find((cell) => cell.closest('.nq-grid__scroller') === scroller.current);
    if (!target) return;
    pendingFocus.current = false;
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });

  function moveTo(row: number, col: number) {
    let target = Math.max(-1, Math.min(rows.length - 1, row));
    // Details are passed over in the direction of travel; Tab is the way into them.
    if (rows[target]?.kind === 'detail') {
      const onward = target > activeRow && target + 1 < rows.length;
      target += onward ? 1 : -1;
    }
    const cursor = { row: target, id: rows[target]?.id };
    pendingFocus.current = true;
    setActive({ ...cursor, col: Math.max(0, Math.min(layout.length - 1, col)) });
    if (target >= 0) setRecord(cursor);
    const element = scroller.current;
    if (!element || target < 0) return;
    // Rows outside the window do not exist yet: scroll first, focus after they render.
    if (target < start || target >= end) element.scrollTop = offsets[target] as number;
  }

  const pageRows = Math.max(1, Math.floor(viewHeight / rowHeight) - 3);
  const moveRecord: NavigatorProps['onMove'] = (to) => {
    const targets = {
      first: 0,
      pageUp: Math.max(0, recordRow - pageRows),
      previous: Math.max(0, recordRow - 1),
      next: recordRow + 1,
      pageDown: recordRow + pageRows,
      last: rows.length - 1,
    };
    moveTo(targets[to], activeCol);
  };

  const isExpandable = (row: T) => hasDetail && (detail?.isExpandable?.(row) ?? true);

  /** Without `open`, flips the current state. */
  function setDetailOpen(model: GridRowModel<T> | undefined, open?: boolean) {
    if (model?.kind !== 'data' || !isExpandable(model.row)) return;
    if (open !== openDetails.has(model.id)) api.toggleDetail(model.id);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    // Keys pressed in a detail grid bubble up here, but they are not for this one.
    if (target.closest('.nq-grid__scroller') !== event.currentTarget) return;
    const nav = target.dataset.nav;
    if (!nav) {
      // Escape steps out of a control inside a cell, back to the cell.
      const cell = target.closest<HTMLElement>('[data-nav]');
      if (event.key === 'Escape' && cell && !event.defaultPrevented) cell.focus();
      return;
    }
    const [row, col] = nav.split(':').map(Number) as [number, number];
    const model = rows[row];
    const item = layout[col];
    const forward = dir === 'rtl' ? -1 : 1;
    const jump = event.ctrlKey || event.metaKey;
    const step = (delta: 1 | -1) => {
      // On a group row, the arrows open and close it as in a tree.
      if (model?.kind === 'group' && model.expanded !== delta > 0) api.toggleGroup(model.id);
      else if (model?.kind !== 'group') moveTo(row, col + delta);
    };
    const editCell = (typed?: string) => {
      if (model?.kind !== 'data' || !canUpdate(model.row)) return false;
      if (mode === 'cell' && (!item?.column || !isEditable(item.column, model.row))) return false;
      startEdit(model.row, item?.id, typed);
      return true;
    };

    switch (event.key) {
      case 'ArrowDown':
        if (event.altKey && row === -1) {
          target.querySelector<HTMLElement>('.nq-grid__filter-button')?.click();
        } else if (event.altKey) setDetailOpen(model, true);
        else moveTo(row + 1, col);
        break;
      case 'ArrowUp':
        if (event.altKey) setDetailOpen(model, false);
        else moveTo(row - 1, col);
        break;
      case 'ArrowRight':
        step(forward);
        break;
      case 'ArrowLeft':
        step(-forward as 1 | -1);
        break;
      case 'PageDown':
        moveTo(row + pageRows, col);
        break;
      case 'PageUp':
        moveTo(Math.max(0, row - pageRows), col);
        break;
      case 'Home':
        moveTo(jump ? 0 : row, firstDataColumn);
        break;
      case 'End':
        moveTo(jump ? rows.length - 1 : row, layout.length - 1);
        break;
      case 'F2':
        editCell();
        break;
      case 'Delete':
        if (jump && model?.kind === 'data' && canDelete(model.row)) void removeRow(model.row);
        break;
      case 'ContextMenu':
        // The browser follows with its own contextmenu event on the same cell.
        return;
      case 'Enter':
        if (row === -1) {
          if (item?.column && item.column.sortable !== false) {
            dispatch({
              type: 'toggleSort',
              field: item.column.field,
              additive: event.shiftKey && canMultiSort,
            });
          }
        } else if (model?.kind === 'group') api.toggleGroup(model.id);
        else if (item?.kind === 'expand') setDetailOpen(model);
        else if (model?.kind === 'data') {
          const control = target.querySelector<HTMLElement>('button, a[href], input');
          if (control) control.focus();
          else if (!editCell()) (props.onRowOpen ?? props.onRowClick)?.(model.row);
        }
        break;
      case ' ':
        if (model?.kind === 'group') api.toggleGroup(model.id);
        else if (row === -1 && item?.kind === 'select') void selectAll(allSelected === false);
        else if (item?.kind === 'expand') setDetailOpen(model);
        else if (model?.kind === 'data') {
          if (item?.column?.type === 'boolean') activateCell(model.row, item.id);
          else if (selectable) api.toggleRow(model.key, row, event.shiftKey);
        }
        break;
      default:
        // Any printable character starts editing with it.
        if (event.key.length !== 1 || jump || event.altKey || !editCell(event.key)) return;
    }
    event.preventDefault();
  }

  // ── Commands ────────────────────────────────────────────────────────────
  const text = useMemo(() => ({ yes: t('grid.yes'), no: t('grid.no') }), [t]);
  const [filterEditorOpen, setFilterEditorOpen] = useState(false);
  const [chooserOpen, setChooserOpen] = useState(false);

  function bestFit(ids?: string[]) {
    if (!scroller.current) return;
    const targets = columns.filter((column) => !ids || ids.includes(column.id));
    dispatch({
      type: 'widths',
      widths: bestFitWidths(targets, data, scroller.current, format, text),
    });
  }

  async function exportTo(kind: 'xlsx' | 'csv') {
    const name = props.exportName ?? label;
    try {
      const grouped = state.groups.flatMap(
        (group) => columns.find((column) => column.field === group.field) ?? [],
      );
      const visible = layout.flatMap((item) => item.column ?? []);
      const table = toExportTable(await loadEverything(), [...grouped, ...visible], format, text);
      const blob =
        kind === 'csv'
          ? toCsvBlob(table)
          : toXlsxBlob(table, { rtl: dir === 'rtl', sheetName: name });
      downloadBlob(blob, `${name}.${kind}`);
    } catch (error) {
      toast(t('grid.exportFailed', { error: messageOf(error) }), { tone: 'danger' });
    }
  }

  const expandAll = (byDefault: boolean) => setExpansion({ byDefault, flipped: new Set() });
  const toggles = {
    groupPanel: () => dispatch({ type: 'toggle', panel: 'showGroupPanel' }),
    filterRow: () => dispatch({ type: 'toggle', panel: 'showFilterRow' }),
    findPanel: () => dispatch({ type: 'toggle', panel: 'showFindPanel' }),
  };

  const panelEntries: MenuEntry[] = [
    ...(groupable
      ? [
          {
            label: t(state.showGroupPanel ? 'grid.hideGroupPanel' : 'grid.showGroupPanel'),
            icon: 'group' as const,
            onSelect: toggles.groupPanel,
          },
        ]
      : []),
    {
      label: t(state.showFindPanel ? 'grid.hideFindPanel' : 'grid.showFindPanel'),
      icon: 'search',
      onSelect: toggles.findPanel,
    },
    {
      label: t(state.showFilterRow ? 'grid.hideFilterRow' : 'grid.showFilterRow'),
      icon: 'filter',
      onSelect: toggles.filterRow,
    },
    ...(canCompound
      ? [
          {
            label: t('grid.filterEditor'),
            icon: 'filter' as const,
            onSelect: () => setFilterEditorOpen(true),
          },
        ]
      : []),
  ];

  function openColumnMenu(event: MouseEvent | KeyboardEvent, id: string) {
    const column = columns.find((item) => item.id === id);
    if (!column) return;
    const { field } = column;
    const sort = state.sort.find((item) => item.field === field);
    const ids = orderColumns(columns, state.order).map((item) => item.id);
    const shown = ids.filter((item) => !state.hidden.includes(item));
    const before = shown[shown.indexOf(id) - 1];
    const after = shown[shown.indexOf(id) + 1];
    const side = state.pinned[id] === undefined ? (column.pinned ?? null) : state.pinned[id];
    const pin = (next: 'start' | 'end' | null) => () => dispatch({ type: 'pin', id, side: next });
    const entries: MenuEntry[] = [];
    if (column.sortable !== false) {
      entries.push(
        {
          label: t('grid.sortAsc'),
          icon: 'arrowUp',
          onSelect: () => dispatch({ type: 'sort', field, dir: 'asc' }),
        },
        {
          label: t('grid.sortDesc'),
          icon: 'arrowDown',
          onSelect: () => dispatch({ type: 'sort', field, dir: 'desc' }),
        },
      );
      if (sort) {
        entries.push({
          label: t('grid.clearSort'),
          onSelect: () => dispatch({ type: 'sort', field, dir: null, additive: true }),
        });
      }
    }
    entries.push('separator');
    if (column.groupable !== false) {
      entries.push({
        label: t('grid.groupBy'),
        icon: 'group',
        onSelect: () => dispatch({ type: 'group', field, on: true }),
      });
    }
    entries.push('separator');
    if (column.hideable !== false) {
      entries.push({
        label: t('grid.hide'),
        onSelect: () => dispatch({ type: 'hide', id, hidden: true }),
      });
    }
    entries.push(
      {
        label: t('grid.columnChooser'),
        icon: 'columns',
        onSelect: () => setChooserOpen(true),
      },
      { label: t('grid.bestFit'), icon: 'bestFit', onSelect: () => bestFit([id]) },
      { label: t('grid.bestFitAll'), onSelect: () => bestFit() },
      'separator',
    );
    if (before) {
      entries.push({
        label: t('grid.moveStart'),
        icon: 'chevronStart',
        onSelect: () => dispatch({ type: 'move', id, target: before, ids }),
      });
    }
    if (after) {
      entries.push({
        label: t('grid.moveEnd'),
        icon: 'chevronEnd',
        onSelect: () => dispatch({ type: 'move', id, target: after, ids }),
      });
    }
    if (side) entries.push({ label: t('grid.unpin'), icon: 'pinOff', onSelect: pin(null) });
    else {
      entries.push(
        { label: t('grid.pinStart'), icon: 'pin', onSelect: pin('start') },
        { label: t('grid.pinEnd'), icon: 'pin', onSelect: pin('end') },
      );
    }
    entries.push('separator', ...panelEntries);
    menu.open(event, entries);
  }

  function openGridMenu(event: MouseEvent) {
    const entries: MenuEntry[] = [
      { label: t('grid.refresh'), icon: 'refresh', onSelect: reload },
      { label: t('grid.exportXlsx'), icon: 'table', onSelect: () => void exportTo('xlsx') },
      { label: t('grid.exportCsv'), icon: 'file', onSelect: () => void exportTo('csv') },
      'separator',
      { label: t('grid.columnChooser'), icon: 'columns', onSelect: () => setChooserOpen(true) },
      { label: t('grid.bestFitAll'), icon: 'bestFit', onSelect: () => bestFit() },
      'separator',
      ...panelEntries,
      'separator',
    ];
    if (state.groups.length > 0) {
      entries.push(
        { label: t('grid.expandAll'), onSelect: () => expandAll(true) },
        { label: t('grid.collapseAll'), onSelect: () => expandAll(false) },
      );
    }
    menu.open(event, entries);
  }

  function openSummaryMenu(event: MouseEvent, id: string) {
    const column = columns.find((item) => item.id === id);
    if (!column) return;
    const current = summaryOf(column, state);
    const types = column.type === 'number' ? SUMMARY_TYPES : (['count'] as SummaryType[]);
    menu.open(event, [
      ...types.map((type) => ({
        label: t(`grid.summary.${type}`),
        checked: current === type,
        onSelect: () => dispatch({ type: 'summary', id, summary: type }),
      })),
      'separator',
      {
        label: t('grid.summaryNone'),
        checked: current === null,
        onSelect: () => dispatch({ type: 'summary', id, summary: null }),
      },
    ]);
  }

  useImperativeHandle(
    props.ref,
    (): DataGridHandle<T> => ({
      addRow: () => {
        if (canAdd) addRow();
      },
      editRow: () => {
        if (focusedRow && canUpdate(focusedRow)) startEdit(focusedRow, layout[activeCol]?.id);
      },
      deleteRow: () => {
        if (focusedRow && canDelete(focusedRow)) void removeRow(focusedRow);
      },
      refresh: reload,
      exportTo,
      showFilterEditor: () => setFilterEditorOpen(canCompound),
      showColumnChooser: () => setChooserOpen(true),
      clearFilter: () => {
        dispatch({ type: 'clearFilters' });
        dispatch({ type: 'search', text: '' });
      },
      setFilter: (id, next) => dispatch({ type: 'filter', id, filter: next }),
      toggle: (panel) => toggles[panel](),
      expandAll: () => expandAll(true),
      collapseAll: () => {
        expandAll(false);
        setOpenDetails(NO_DETAILS);
      },
      bestFit: () => bestFit(),
      getFocusedRow: () => focusedRow,
      loadAllRows: () => loadEverything(),
    }),
  );

  // ── Render ──────────────────────────────────────────────────────────────
  const columnDrag = useColumnDrag(root, (id, target) => {
    const column = columns.find((item) => item.id === id);
    if (!column) return;
    if (target.kind === 'groupPanel') {
      dispatch({ type: 'group', field: column.field, on: true });
    } else {
      const ids = orderColumns(columns, state.order).map((item) => item.id);
      dispatch({ type: 'move', id, target: target.id, ids });
    }
  });
  const context: GridContextValue<T> = {
    api,
    t,
    format,
    text,
    state,
    columns,
    layout,
    viewport: size.width,
    columnDrag,
    canMultiSort,
  };
  const rowContext = useMemo(() => ({ api, t, format, text }), [api, t, format, text]);
  const hasSummary = columns.some((column) => summaryOf(column, state)) && load.summary;
  const isGrouped = state.groups.length > 0;
  const isAdding = edit !== null && edit.row === null && mode === 'cell';
  const showNewItemRow = canAdd && mode === 'cell' && (editing?.newItemRow ?? true);
  // Keeps the focused cell clear of everything that stays put while the data scrolls.
  const pinnedWidth = (side: 'start' | 'end') =>
    layout.reduce((sum, item) => sum + (item.pin?.side === side ? item.width : 0), 0);
  const headHeight =
    rowHeight * (1 + Number(state.showFilterRow) + Number(showNewItemRow || isAdding)) + 4;
  const footHeight = hasSummary ? rowHeight + 4 : 0;
  const rowDrag = useRowDrag<T>({
    grid: root,
    scroller,
    body,
    room: viewHeight - headHeight - footHeight,
    dropAt: ({ id }, y) => order().dropAt(indexOf(id), y, offsets),
    onDrop: (dragged, { target, place }) => void moveRow(dragged, target, place),
  });
  const dropMark = rowDrag.drag?.target;
  // A row and its branch fade while they are on the move, and until the new place is saved.
  const onTheMove = rowDrag.drag?.item.id ?? movingId;
  const movingFrom = onTheMove === null ? -1 : indexOf(onTheMove);
  const movingTo = movingFrom < 0 ? -1 : order().branchEnd(movingFrom);
  const firstColumn = layout.find((item) => item.column)?.column;
  // The record counter skips groups and details, which are not records.
  const recordIndex = useMemo(() => {
    let count = -1;
    for (let i = 0; i <= recordRow; i++) {
      const row = rows[i];
      if (row?.kind === 'data' || (row?.kind === 'loading' && row.isRecord)) count++;
    }
    return count;
  }, [rows, recordRow]);
  // Open details and the row being edited stay mounted off screen, or scrolling would
  // discard what was typed, sorted or filtered in them.
  const keptRows = useMemo(() => {
    const editedKey = edit?.row == null ? undefined : source.keyOf(edit.row);
    if (openDetails.size === 0 && editedKey === undefined) return [];
    return rows.flatMap((row, index) =>
      row.kind === 'detail' || (row.kind === 'data' && row.key === editedKey) ? index : [],
    );
  }, [rows, openDetails, edit, source]);
  const rendered = [
    ...keptRows.filter((index) => index < start),
    ...Array.from({ length: Math.max(0, end - start) }, (_, offset) => start + offset),
    ...keptRows.filter((index) => index >= end),
  ];

  return (
    <GridContextProvider value={context}>
      <div
        ref={root}
        className="nq-grid"
        style={{ height: props.height === 'auto' ? undefined : props.height }}
        onKeyDown={(event) => {
          if (!(event.ctrlKey || event.metaKey) || event.code !== 'KeyF') return;
          // Inside a detail grid, Ctrl+F searches that grid.
          if ((event.target as Element).closest('.nq-grid') !== event.currentTarget) return;
          event.preventDefault();
          if (!state.showFindPanel) toggles.findPanel();
          requestAnimationFrame(() => findInput.current?.querySelector('input')?.focus());
        }}
      >
        <TopPanel findInput={findInput} findProps={props.findProps} />
        {loadError && (
          <Alert
            action={
              <Button size="sm" onClick={reload}>
                {t('grid.retry')}
              </Button>
            }
          >
            {t('grid.loadFailed', { error: loadError.message })}
          </Alert>
        )}
        <div
          ref={measure}
          className={cx(
            'nq-grid__scroller',
            isFetching && !isLoading && !isRemote && 'is-fetching',
          )}
          role={isGrouped || hasDetail ? 'treegrid' : 'grid'}
          aria-label={label}
          aria-busy={isFetching}
          aria-rowcount={(paging ? totalCount : rows.length) + headerRows}
          aria-colcount={layout.length}
          aria-multiselectable={selectable || undefined}
          style={
            {
              maxHeight: props.height === undefined ? 640 : undefined,
              scrollPaddingBlock: `${headHeight}px ${footHeight}px`,
              scrollPaddingInline: `${pinnedWidth('start')}px ${pinnedWidth('end')}px`,
              '--nq-grid-columns': layout.map((item) => `${item.width}px`).join(' '),
              '--nq-grid-width': `${totalWidth}px`,
            } as CSSProperties
          }
          onScroll={(event) =>
            setScrollTop(Math.floor(event.currentTarget.scrollTop / rowHeight) * rowHeight)
          }
          onKeyDown={onKeyDown}
          onFocus={(event) => {
            const target = event.target as HTMLElement;
            const nav = target.dataset.nav;
            if (!nav || target.closest('.nq-grid__scroller') !== event.currentTarget) return;
            const [row, col] = nav.split(':').map(Number) as [number, number];
            const cursor = { row, id: rows[row]?.id };
            if (row !== activeRow || col !== active.col) setActive({ ...cursor, col });
            if (row >= 0) setRecord(cursor);
          }}
        >
          <Header<T>
            activeColumn={tabRow === -1 ? activeCol : null}
            allSelected={allSelected}
            onSelectAll={(selected) => void selectAll(selected)}
            onColumnMenu={openColumnMenu}
            onBestFit={(id) => bestFit([id])}
            loadValues={async (column) => {
              const others = buildFilter(state, columns, column.id);
              const choices = column.filterOptions ?? column.options;
              if (capabilities?.[column.field]?.groupable === false && Array.isArray(choices)) {
                const values = choices.map(({ value }: { value: unknown }) => ({ value }));
                return { values, totalCount: values.length };
              }
              if (source.capabilities?.remote && source.loadGroups) {
                const { groups, totalCount } = await source.loadGroups({
                  group: { field: column.field, dir: 'asc' },
                  take: MAX_VALUES,
                  ...(others ? { filter: others } : {}),
                  ...(query.search ? { search: query.search } : {}),
                });
                return { values: groups, totalCount };
              }
              // An explicit undefined removes the filter that `query` carries.
              const values = distinctValues(
                await loadEverything({ filter: combineFilters(others) as never, sort: [] }),
                column,
              );
              return { values, totalCount: values.length };
            }}
            corner={
              <button
                ref={corner}
                type="button"
                className="nq-grid__corner"
                aria-label={t('grid.menu')}
                title={t('grid.menu')}
                onClick={openGridMenu}
              >
                <Icon name="menu" size={13} />
              </button>
            }
          >
            {isAdding ? (
              <EditRow<T> key="new" row={null} initial={edit.initial} columnId={edit.columnId} />
            ) : (
              showNewItemRow && (
                <div className="nq-grid__row nq-grid__row--new-item" role="row">
                  <button
                    type="button"
                    className="nq-grid__new-item"
                    style={{ width: size.width || undefined }}
                    onClick={addRow}
                  >
                    <Icon name="star" size={12} />
                    <span>{t('grid.newItemRow')}</span>
                  </button>
                </div>
              )
            )}
          </Header>
          <div
            ref={body}
            className={cx('nq-grid__body', rowDrag.drag && 'is-reordering')}
            role="rowgroup"
            style={{ height: bodyHeight }}
          >
            {rendered.map((index) => {
              const item = rows[index] as GridRowModel<T>;
              const top = offsets[index] as number;
              const height = (offsets[index + 1] as number) - top;
              const position = { index, top, height, ariaOffset: headerRows };
              if (item.kind === 'detail') {
                return (
                  <DetailRow<T>
                    key={item.id}
                    id={item.id}
                    row={item.row}
                    views={detail?.views ?? []}
                    top={top}
                    height={height}
                    maxHeight={detail?.maxHeight ?? DETAIL_MAX_HEIGHT}
                    ariaRowIndex={index + headerRows + 1}
                    onHeightChange={setDetailHeight}
                  />
                );
              }
              if (item.kind === 'loading') {
                return <LoadingRow key={item.id} isActive={tabRow === index} {...position} />;
              }
              if (item.kind === 'group') {
                return (
                  <GroupRow
                    key={item.id}
                    node={item.node}
                    expanded={item.expanded}
                    focused={recordRow === index}
                    isActive={tabRow === index}
                    {...position}
                  />
                );
              }
              const isEdited =
                mode === 'cell' && edit?.row != null && source.keyOf(edit.row) === item.key;
              if (isEdited) {
                return (
                  <EditRow<T>
                    key={item.id}
                    row={edit.row}
                    initial={{}}
                    columnId={edit.columnId}
                    typed={edit.typed}
                    position={position}
                  />
                );
              }
              return (
                <DataRow<T>
                  key={item.id}
                  row={item.row}
                  rowId={item.id}
                  rowKey={item.key}
                  selected={selection.has(item.key)}
                  focused={recordRow === index}
                  clickable={
                    Boolean(props.onRowClick) && (startsOnDoubleClick || !canUpdate(item.row))
                  }
                  movable={canMove(item.row)}
                  moving={index >= movingFrom && index < movingTo}
                  color={props.rowColor?.(item.row)}
                  detailOpen={isExpandable(item.row) ? openDetails.has(item.id) : null}
                  activeColumn={tabRow === index ? activeCol : null}
                  layout={layout}
                  context={rowContext}
                  {...position}
                />
              );
            })}
            {dropMark && (
              <div className="nq-grid__drop-mark" style={{ top: offsets[dropMark.at] }} />
            )}
          </div>
          {rows.length === 0 && (
            <div className="nq-grid__placeholder" style={{ width: size.width || undefined }}>
              {isLoading ? (
                <div className="nq-grid__loading" role="status">
                  <Spinner />
                  {t('grid.loading')}
                </div>
              ) : loadError ? null : isFiltered ? (
                <EmptyState icon="search" title={t('grid.noMatches')} />
              ) : (
                (props.emptyState ?? <EmptyState icon="table" title={t('grid.empty')} />)
              )}
            </div>
          )}
          {hasSummary && (
            <div className="nq-grid__foot" role="rowgroup">
              <div className="nq-grid__row nq-grid__row--foot" role="row">
                {layout.map((item) => {
                  const { column } = item;
                  const request = column ? summaryRequest(column, state) : null;
                  const type = request?.type;
                  const value = request ? load.summary?.[summaryKey(request)] : null;
                  return (
                    <Cell
                      key={item.id}
                      layout={item}
                      role="gridcell"
                      onContextMenu={(event) => openSummaryMenu(event, item.id)}
                    >
                      {column && type && value !== null && value !== undefined && (
                        <span className="nq-grid__summary" title={t(`grid.summary.${type}`)}>
                          {type !== 'count' && `${t(`grid.summary.${type}`)}=`}
                          {formatSummary(column, type, value, context)}
                        </span>
                      )}
                    </Cell>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <FilterPanel
          filter={filter}
          onEdit={canCompound ? () => setFilterEditorOpen(true) : null}
        />
        {((props.navigator ?? true) || paging) && (
          <div className="nq-grid__bottom">
            {(props.navigator ?? true) && (
              <Navigator
                current={Math.max(0, recordIndex) + (paging ? state.page * state.pageSize : 0)}
                total={totalCount}
                onMove={moveRecord}
                onAdd={canAdd ? addRow : null}
                onDelete={
                  editing && source.remove && editing.allowDelete !== false
                    ? () => {
                        if (focusedRow) void removeRow(focusedRow);
                      }
                    : null
                }
                onEdit={
                  editing && source.update && editing.allowUpdate !== false
                    ? () => {
                        if (focusedRow) startEdit(focusedRow, layout[activeCol]?.id);
                      }
                    : null
                }
                canDelete={focusedRow !== null && canDelete(focusedRow)}
                canEdit={focusedRow !== null && canUpdate(focusedRow)}
              />
            )}
            {paging && <Pager totalCount={totalCount} pageSizes={props.pageSizes ?? PAGE_SIZES} />}
          </div>
        )}
        {chooserOpen && (
          <ColumnChooser
            anchor={corner}
            onClose={() => {
              setChooserOpen(false);
              corner.current?.focus();
            }}
          />
        )}
        {filterEditorOpen && (
          <FilterEditor<T>
            initial={filter}
            onApply={(expression) =>
              dispatch({ type: 'applyFilter', ...splitFilter(expression, columns) })
            }
            onClose={() => setFilterEditorOpen(false)}
          />
        )}
        {edit && mode === 'popup' && (
          <EditDialog<T>
            row={edit.row}
            initial={edit.initial}
            formColumns={editing?.formColumns ?? (columns.length > 5 ? 2 : 1)}
          />
        )}
        {columnDrag.drag && (
          <DragGhost
            drag={columnDrag.drag}
            icon={columnDrag.drag.target?.kind === 'groupPanel' ? 'group' : 'columns'}
          >
            {columnDrag.drag.item.title}
          </DragGhost>
        )}
        {rowDrag.drag && (
          <DragGhost drag={rowDrag.drag} icon="grip">
            {firstColumn &&
              formatValue(
                firstColumn,
                getValue(rowDrag.drag.item.row, firstColumn.field),
                rowDrag.drag.item.row,
                format,
                text,
              )}
          </DragGhost>
        )}
        {menu.element}
      </div>
    </GridContextProvider>
  );
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
