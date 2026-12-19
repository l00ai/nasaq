import { Checkbox, cx, Icon, useNasaq } from '@nasaq/ui';
import { type PointerEvent, type ReactNode, useRef, useState } from 'react';
import { type LayoutColumn, MIN_COLUMN_WIDTH, type ResolvedColumn } from '../model/columns';
import { isActiveFilter } from '../model/query';
import { Cell } from './cell';
import { useGridContext } from './context';
import { FilterCell } from './filter-cell';
import { HeaderFilter, type ValueList } from './header-filter';

export interface HeaderProps<T> {
  /** Column that can be reached with Tab, or null when focus is elsewhere. */
  activeColumn: number | null;
  allSelected: boolean | 'some';
  onSelectAll(selected: boolean): void;
  onColumnMenu(event: React.MouseEvent | React.KeyboardEvent, columnId: string): void;
  onBestFit(columnId: string): void;
  loadValues(column: ResolvedColumn<T>): Promise<ValueList>;
  /** The grid menu, in the corner above the indicator. */
  corner: ReactNode;
  /** The new item row, which stays put while data scrolls. */
  children?: ReactNode;
}

export function Header<T>(props: HeaderProps<T>) {
  const { state, layout, t } = useGridContext<T>();
  return (
    <div className="nq-grid__head" role="rowgroup">
      <div className="nq-grid__row nq-grid__row--head" role="row" aria-rowindex={1}>
        {layout.map((item, index) => {
          const nav = {
            'data-nav': `-1:${index}`,
            tabIndex: index === props.activeColumn ? 0 : -1,
            'aria-colindex': index + 1,
          };
          if (item.kind === 'data') {
            return <HeaderCell key={item.id} layout={item} nav={nav} {...props} />;
          }
          return (
            <Cell key={item.id} layout={item} role="columnheader" {...nav}>
              {item.kind === 'indicator' && props.corner}
              {item.kind === 'select' && (
                <Checkbox
                  aria-label={t('grid.selectAll')}
                  value={props.allSelected === true}
                  indeterminate={props.allSelected === 'some'}
                  onValueChange={props.onSelectAll}
                />
              )}
            </Cell>
          );
        })}
      </div>
      {state.showFilterRow && (
        <div className="nq-grid__row nq-grid__row--filter" role="row" aria-rowindex={2}>
          {layout.map((item) => (
            <Cell key={item.id} layout={item} role="gridcell">
              {item.kind === 'indicator' && <Icon name="filter" size={12} />}
              {item.column && item.column.filterable !== false && (
                <FilterCell column={item.column} />
              )}
            </Cell>
          ))}
        </div>
      )}
      {props.children}
    </div>
  );
}

function HeaderCell<T>({
  layout,
  nav,
  onColumnMenu,
  onBestFit,
  loadValues,
}: HeaderProps<T> & {
  layout: LayoutColumn<T>;
  nav: { 'data-nav': string; tabIndex: number; 'aria-colindex': number };
}) {
  const { state, api, t, columnDrag, canMultiSort } = useGridContext<T>();
  const { dir } = useNasaq();
  const filterButton = useRef<HTMLButtonElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const column = layout.column;
  if (!column) return null;

  const { id, field, title } = column;
  const sortable = column.sortable !== false;
  const sortIndex = state.sort.findIndex((item) => item.field === field);
  const sort = state.sort[sortIndex];
  const filter = state.filters[id];
  const isFiltered = Boolean(filter && isActiveFilter(filter));
  const { drag } = columnDrag;
  const isDropTarget = drag?.target?.kind === 'column' && drag.target.id === id;

  function startResize(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.stopPropagation();
    const handle = event.currentTarget;
    const startX = event.clientX;
    // A column pinned to the end grows toward the start.
    const sign = (dir === 'rtl' ? -1 : 1) * (layout.pin?.side === 'end' ? -1 : 1);
    const minimum = column?.minWidth ?? MIN_COLUMN_WIDTH;
    handle.setPointerCapture(event.pointerId);
    const onMove = (move: globalThis.PointerEvent) => {
      const width = Math.round(layout.width + (move.clientX - startX) * sign);
      api.dispatch({ type: 'resize', id, width: Math.max(minimum, width) });
    };
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  }

  return (
    <Cell
      layout={layout}
      role="columnheader"
      aria-sort={sort ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
      className={cx(
        'nq-grid__header-cell',
        drag?.item.id === id && 'is-dragging',
        isDropTarget && 'is-drop-target',
        isFiltered && 'is-filtered',
      )}
      data-column={id}
      onContextMenu={(event) => onColumnMenu(event, id)}
      onPointerDown={(event) => {
        if (!(event.target as Element).closest('button, [popover]')) {
          columnDrag.start(event, { id, title });
        }
      }}
      {...nav}
    >
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the grid handles Enter on the cell */}
      <div
        className={cx('nq-grid__header-label', sortable && 'is-sortable')}
        onClick={(event) => {
          if (!sortable) return;
          // Ctrl+click removes a column from the sort; a plain click only flips its direction.
          if (event.ctrlKey || event.metaKey) {
            api.dispatch({ type: 'sort', field, dir: null, additive: true });
          } else {
            const next = sort?.dir === 'asc' ? 'desc' : 'asc';
            api.dispatch({
              type: 'sort',
              field,
              dir: next,
              additive: event.shiftKey && canMultiSort,
            });
          }
        }}
        title={title}
      >
        <span className="nq-grid__text">{title}</span>
        {sort && (
          <span className="nq-grid__sort">
            <Icon name={sort.dir === 'asc' ? 'chevronUp' : 'chevronDown'} size={13} />
            {state.sort.length > 1 && sortIndex + 1}
          </span>
        )}
      </div>
      {column.filterable !== false && (
        <button
          ref={filterButton}
          type="button"
          className="nq-grid__filter-button"
          aria-label={t('grid.filterButton', { column: title })}
          aria-haspopup="dialog"
          aria-expanded={filterOpen}
          tabIndex={-1}
          onClick={() => setFilterOpen((current) => !current)}
        >
          <Icon name="filter" size={13} />
        </button>
      )}
      {filterOpen && (
        <HeaderFilter
          column={column}
          anchor={filterButton}
          loadValues={loadValues}
          onClose={() => {
            setFilterOpen(false);
            filterButton.current?.closest<HTMLElement>('[data-nav]')?.focus();
          }}
        />
      )}
      <div
        className="nq-grid__resizer"
        aria-hidden="true"
        onPointerDown={startResize}
        onDoubleClick={() => onBestFit(id)}
      />
    </Cell>
  );
}
