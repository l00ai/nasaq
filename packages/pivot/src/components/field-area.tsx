import { Button, CheckList, cx, Icon, Popover } from '@nasaq/ui';
import { Fragment, useMemo, useRef, useState } from 'react';
import type { PivotArea } from '../types';
import { usePivotContext } from './context';
import { startResize } from './start-resize';

export interface FieldAreaProps {
  area: PivotArea;
  orientation?: 'horizontal' | 'vertical';
  /** What an empty area says. */
  hint: string;
  className?: string;
  /** Gives each field the width of the column it heads, and a handle to change it. */
  widthOf?(id: string): number;
  onResize?(id: string, width: number): void;
}

/** A row or a list of field headers that fields can be dropped into. */
export function FieldArea(props: FieldAreaProps) {
  const { area, orientation = 'horizontal', hint, className, widthOf, onResize } = props;
  const { state, t, drag, openAreaMenu } = usePivotContext();
  const ids = state.areas[area];
  const target = drag.drag?.target;
  const dropIndex = target?.area === area ? target.index : null;
  return (
    <div
      role="group"
      aria-label={t(`pivot.${area}Area`)}
      data-pivot-area={area}
      data-orientation={orientation}
      className={cx(
        'nq-pivot__area',
        `nq-pivot__area--${orientation}`,
        dropIndex !== null && 'is-over',
        className,
      )}
      onContextMenu={openAreaMenu}
    >
      {ids.map((id, index) => (
        <Fragment key={id}>
          {dropIndex === index && <span className="nq-pivot__marker" />}
          <FieldHeader
            id={id}
            area={area}
            {...(widthOf ? { width: widthOf(id) } : {})}
            {...(onResize ? { onResize: (width: number) => onResize(id, width) } : {})}
          />
        </Fragment>
      ))}
      {dropIndex === ids.length && <span className="nq-pivot__marker" />}
      {ids.length === 0 && <span className="nq-pivot__hint">{hint}</span>}
    </div>
  );
}

interface FieldHeaderProps {
  id: string;
  area: PivotArea;
  width?: number;
  onResize?(width: number): void;
}

const MIN_WIDTH = 60;

function FieldHeader({ id, area, width, onResize }: FieldHeaderProps) {
  const { state, dispatch, fields, t, drag, openFieldMenu } = usePivotContext();
  const filterButton = useRef<HTMLButtonElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const field = fields.find((item) => item.id === id);
  if (!field) return null;

  const sortable = area === 'row' || area === 'column';
  const dir = state.sort[id] ?? field.sort ?? 'asc';
  const isFiltered = Boolean(state.excluded[id]);

  return (
    <div
      data-pivot-field={id}
      className={cx('nq-pivot__field', drag.drag?.item.id === id && 'is-dragging')}
      style={width === undefined ? undefined : { width }}
      onContextMenu={(event) => openFieldMenu(event, id)}
      onPointerDown={(event) => {
        if ((event.target as Element).closest('[popover], [data-no-drag]')) return;
        drag.start(event, { id, title: field.title });
      }}
    >
      <button
        type="button"
        className="nq-pivot__field-label"
        title={field.title}
        onClick={() => {
          if (sortable) dispatch({ type: 'sort', id, dir: dir === 'asc' ? 'desc' : 'asc' });
        }}
      >
        <span className="nq-pivot__text">{field.title}</span>
        {sortable && <Icon name={dir === 'asc' ? 'chevronUp' : 'chevronDown'} size={12} />}
        {area === 'data' && <Icon name="sigma" size={12} />}
      </button>
      {area !== 'data' && (
        <button
          ref={filterButton}
          type="button"
          data-no-drag
          className={cx('nq-pivot__field-filter', isFiltered && 'is-active')}
          aria-label={t('pivot.filter', { field: field.title })}
          aria-haspopup="dialog"
          aria-expanded={filterOpen}
          onClick={() => setFilterOpen((current) => !current)}
        >
          <Icon name="filter" size={12} />
        </button>
      )}
      {onResize && (
        <span
          aria-hidden="true"
          data-no-drag
          className="nq-pivot__resizer"
          onPointerDown={(event) => {
            if (width !== undefined) startResize(event, width, MIN_WIDTH, onResize);
          }}
        />
      )}
      <Popover
        open={filterOpen}
        onClose={() => {
          setFilterOpen(false);
          filterButton.current?.focus();
        }}
        anchor={filterButton}
        role="dialog"
        aria-label={t('pivot.filter', { field: field.title })}
        className="nq-pivot__filter"
      >
        <FieldFilter id={id} onClose={() => setFilterOpen(false)} />
      </Popover>
    </div>
  );
}

function FieldFilter({ id, onClose }: { id: string; onClose(): void }) {
  const { state, dispatch, t, listValues } = usePivotContext();
  // Read once for each opening: the values do not depend on this filter.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  const items = useMemo(() => listValues(id), [id]);
  const excluded = new Set(state.excluded[id]);
  const selected = new Set(items.filter((item) => !excluded.has(item.key)).map((item) => item.key));
  return (
    <>
      <CheckList
        items={items}
        selected={selected}
        onSelectedChange={(next) =>
          dispatch({
            type: 'exclude',
            id,
            keys: items.filter((item) => !next.has(item.key)).map((item) => item.key),
          })
        }
      />
      <div className="nq-pivot__filter-footer">
        <Button
          size="sm"
          disabled={excluded.size === 0}
          onClick={() => dispatch({ type: 'exclude', id, keys: [] })}
        >
          {t('pivot.clearFilter')}
        </Button>
        <Button size="sm" onClick={onClose}>
          {t('pivot.close')}
        </Button>
      </div>
    </>
  );
}
