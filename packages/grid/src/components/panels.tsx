import type { FilterExpression } from '@nasaq/core';
import { Button, Checkbox, cx, Icon, IconButton, Popover, TextField } from '@nasaq/ui';
import type { RefObject } from 'react';
import { orderColumns } from '../model/columns';
import { describeFilter } from '../model/describe';
import { useGridContext } from './context';
import { Debounced } from './debounced';
import { useFilterLabels } from './use-filter-labels';

/** Group by box and find panel, on one line above the headers. */
export function TopPanel({
  findInput,
  findProps,
}: {
  findInput: RefObject<HTMLDivElement | null>;
  findProps: Readonly<Record<`data-${string}`, string>> | undefined;
}) {
  const { state, api, t, columns, columnDrag } = useGridContext();
  if (!state.showGroupPanel && !state.showFindPanel) return null;
  const { drag } = columnDrag;
  const dragged = drag && columns.find((column) => column.id === drag.item.id);
  const canDrop = Boolean(dragged && dragged.groupable !== false && state.showGroupPanel);
  return (
    <div
      className={cx(
        'nq-grid__top',
        canDrop && 'is-ready',
        canDrop && drag?.target?.kind === 'groupPanel' && 'is-over',
      )}
      data-drop-group={canDrop || undefined}
    >
      {state.showGroupPanel && (
        <div className="nq-grid__groups">
          {state.groups.length === 0 && (
            <span className="nq-grid__groups-hint">{t('grid.groupPanel')}</span>
          )}
          {state.groups.map((group, level) => {
            const title = columns.find((column) => column.field === group.field)?.title ?? '';
            return (
              <div
                key={group.field}
                className="nq-grid__chip"
                style={{ marginBlockStart: level * 10 }}
              >
                <button
                  type="button"
                  className="nq-grid__chip-label"
                  onClick={() => api.dispatch({ type: 'groupDirection', field: group.field })}
                >
                  {title}
                  <Icon name={group.dir === 'asc' ? 'chevronUp' : 'chevronDown'} size={13} />
                </button>
                <button
                  type="button"
                  className="nq-grid__chip-remove"
                  aria-label={`${t('grid.ungroup')}: ${title}`}
                  onClick={() => api.dispatch({ type: 'group', field: group.field, on: false })}
                >
                  <Icon name="close" size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {state.showFindPanel && (
        <div className="nq-grid__find" ref={findInput}>
          <Debounced
            value={state.search}
            onCommit={(text) => api.dispatch({ type: 'search', text })}
          >
            {(value, onChange) => (
              <TextField
                {...findProps}
                type="search"
                icon="search"
                aria-label={t('grid.find')}
                placeholder={t('grid.find')}
                value={value}
                onValueChange={onChange}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && value) {
                    event.preventDefault();
                    onChange('');
                  }
                }}
              />
            )}
          </Debounced>
        </div>
      )}
    </div>
  );
}

/** Appears under the data while a filter exists. */
export function FilterPanel({
  filter,
  onEdit,
}: {
  filter: FilterExpression | undefined;
  /** Null when the source cannot answer what the editor can express. */
  onEdit: (() => void) | null;
}) {
  const { state, api, t, columns, format, text } = useGridContext();
  const labelOf = useFilterLabels(filter, columns);
  if (!filter) return null;
  const tokens = describeFilter(filter, columns, format, text, t, labelOf);
  return (
    <div className="nq-grid__filter-panel">
      <IconButton
        size="sm"
        icon="close"
        label={t('grid.clearFilter')}
        onClick={() => api.dispatch({ type: 'clearFilters' })}
      />
      <Checkbox
        aria-label={t('grid.enableFilter')}
        value={state.filterEnabled}
        onValueChange={(enabled) => api.dispatch({ type: 'enableFilter', enabled })}
      />
      <div className={cx('nq-grid__filter-text', !state.filterEnabled && 'is-off')}>
        {tokens.map((token, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional text
          <span key={index} className={`nq-grid__token nq-grid__token--${token.kind}`}>
            {token.text}
          </span>
        ))}
      </div>
      {onEdit && (
        <Button size="sm" onClick={onEdit}>
          {t('grid.editFilter')}
        </Button>
      )}
    </div>
  );
}

export function ColumnChooser({
  anchor,
  onClose,
}: {
  anchor: RefObject<Element | null>;
  onClose(): void;
}) {
  const { state, api, t, columns } = useGridContext();
  const hideable = orderColumns(columns, state.order).filter((column) => column.hideable !== false);
  const visibleCount = columns.length - state.hidden.length;
  return (
    <Popover
      open
      onClose={onClose}
      anchor={anchor}
      role="dialog"
      aria-label={t('grid.columnChooser')}
    >
      <div className="nq-grid__chooser">
        <strong>{t('grid.columnChooser')}</strong>
        {hideable.map((column) => {
          const visible = !state.hidden.includes(column.id);
          return (
            <Checkbox
              key={column.id}
              value={visible}
              // A grid with no columns has no header left to bring them back from.
              disabled={visible && visibleCount === 1}
              onValueChange={(on) => api.dispatch({ type: 'hide', id: column.id, hidden: !on })}
            >
              {column.title}
            </Checkbox>
          );
        })}
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            api.dispatch({
              type: 'resetLayout',
              hidden: columns.filter((column) => column.hidden).map((column) => column.id),
            })
          }
        >
          {t('grid.resetColumns')}
        </Button>
      </div>
    </Popover>
  );
}
