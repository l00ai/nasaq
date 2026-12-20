import { type GroupNode, getValue, type RowKey, summaryKey } from '@nasaq/core';
import { Checkbox, cx, Icon, type RuleError, uiMessages, useForm, useMessages } from '@nasaq/ui';
import {
  type CSSProperties,
  type KeyboardEvent,
  memo,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  INDENT_WIDTH,
  INDICATOR_WIDTH,
  type LayoutColumn,
  type ResolvedColumn,
} from '../model/columns';
import { formatValue } from '../model/display';
import { createDraft, type Draft, editableColumns, isEditable } from '../model/edit';
import { summaryRequest } from '../model/query';
import { Cell } from './cell';
import { type GridContextValue, useGridContext } from './context';
import { ColumnEditor } from './editors';

interface Position {
  index: number;
  /** Header rows precede data in the accessibility tree. */
  ariaOffset: number;
  top: number;
  height: number;
}

function rowProps({ index, ariaOffset, top, height }: Position) {
  const style: CSSProperties = { top, height };
  return { role: 'row', style, 'aria-rowindex': index + ariaOffset + 1 };
}

type RowContext<T> = Pick<GridContextValue<T>, 'api' | 't' | 'format' | 'text'>;

/** What a cell shows when it is not being edited. */
function cellContent<T>(
  column: ResolvedColumn<T>,
  row: T,
  value: unknown,
  { format, text }: RowContext<T>,
): ReactNode {
  const label = formatValue(column, value, row, format, text);
  if (column.render) return column.render({ value, row, text: label });
  if (column.type === 'boolean' && !column.format && !column.options) {
    return (
      <span className={cx('nq-grid__check', Boolean(value) && 'is-checked')}>
        {value ? <Icon name="check" size={12} /> : null}
        <span className="nq-visually-hidden">{label}</span>
      </span>
    );
  }
  return (
    <span className="nq-grid__text" title={label}>
      {label}
    </span>
  );
}

export interface DataRowProps<T> extends Position {
  row: T;
  rowId: string;
  rowKey: RowKey;
  selected: boolean;
  focused: boolean;
  /** Whether the detail is open; null when this row has none. */
  detailOpen: boolean | null;
  clickable: boolean;
  /** Whether the indicator can be dragged to move the row. */
  movable: boolean;
  /** On its way to another place. */
  moving: boolean;
  color: string | undefined;
  activeColumn: number | null;
  layout: LayoutColumn<T>[];
  /** Stable between scrolls, so only rows that changed render again. */
  context: RowContext<T>;
}

function DataRowView<T>({
  row,
  rowId,
  rowKey,
  selected,
  focused,
  detailOpen,
  clickable,
  movable,
  moving,
  color,
  activeColumn,
  layout,
  context,
  ...position
}: DataRowProps<T>) {
  const { api, t } = context;
  const shift = useRef(false);

  function content(item: LayoutColumn<T>): ReactNode {
    if (item.kind === 'indicator') {
      const caret = focused && <Icon name="caretEnd" size={12} />;
      if (!movable) return caret;
      return (
        <span
          className="nq-grid__grip"
          // The row's menu says the same to a screen reader.
          aria-hidden="true"
          title={t('grid.dragRow')}
          onPointerDown={(event) => api.startRowDrag(event, row, rowId)}
        >
          {caret || <Icon name="grip" size={12} />}
        </span>
      );
    }
    if (item.kind === 'expand') {
      if (detailOpen === null) return null;
      const label = t(detailOpen ? 'grid.collapseDetail' : 'grid.expandDetail');
      return (
        <button
          type="button"
          className="nq-grid__expand"
          aria-expanded={detailOpen}
          aria-label={label}
          title={label}
          tabIndex={-1}
          onClick={() => api.toggleDetail(rowId)}
        >
          <Icon name={detailOpen ? 'minus' : 'plus'} size={10} />
        </button>
      );
    }
    if (item.kind === 'select') {
      return (
        <div
          className="nq-grid__select"
          onClickCapture={(event) => {
            shift.current = event.shiftKey;
          }}
        >
          <Checkbox
            aria-label={t('grid.selectRow')}
            value={selected}
            onValueChange={() => api.toggleRow(rowKey, position.index, shift.current)}
          />
        </div>
      );
    }
    if (!item.column) return null;
    return cellContent(item.column, row, getValue(row, item.column.field), context);
  }

  const { style, ...attributes } = rowProps(position);
  return (
    <div
      {...attributes}
      style={color ? ({ ...style, '--nq-row-color': color } as CSSProperties) : style}
      className={cx(
        'nq-grid__row nq-grid__row--data',
        color && 'has-color',
        moving && 'is-moving',
        selected && 'is-selected',
        focused && 'is-focused',
        clickable && 'is-clickable',
      )}
      aria-selected={selected || focused}
      onContextMenu={(event) => api.openRowMenu(event, row)}
      onDoubleClick={(event) => {
        const target = event.target as Element;
        if (target.closest('button, a, input')) return;
        const cell = target.closest<HTMLElement>('[data-nav]')?.dataset.nav;
        api.openRow(row, layout[Number(cell?.split(':')[1])]?.id);
      }}
    >
      {layout.map((item, index) => (
        <Cell
          key={item.id}
          layout={item}
          role={item.kind === 'indicator' ? 'rowheader' : 'gridcell'}
          aria-colindex={index + 1}
          data-nav={`${position.index}:${index}`}
          tabIndex={index === activeColumn ? 0 : -1}
          onClick={(event) => {
            if (item.column && !(event.target as Element).closest('button, a, input')) {
              api.clickCell(row, item.id);
            }
          }}
        >
          {content(item)}
        </Cell>
      ))}
    </div>
  );
}

export const DataRow = memo(DataRowView) as typeof DataRowView;

/** A count is a plain number even when the column holds money. */
export function formatSummary<T>(
  column: ResolvedColumn<T>,
  type: string,
  value: number,
  { format, text }: Pick<GridContextValue<T>, 'format' | 'text'>,
): string {
  if (type === 'count' || typeof column.format === 'function') return format.number(value);
  return formatValue(column, value, null, format, text);
}

export interface GroupRowProps<T> extends Position {
  node: GroupNode<T>;
  expanded: boolean;
  focused: boolean;
  isActive: boolean;
}

export function GroupRow<T>({ node, expanded, focused, isActive, ...position }: GroupRowProps<T>) {
  const { api, t, format, text, columns, viewport, state } = useGridContext<T>();
  const column = columns.find((item) => item.field === node.field);
  const label = column
    ? formatValue(
        column,
        node.value,
        // A group on the server has no rows here; one with just its value will do.
        node.rows[0] ?? ({ [node.field]: node.value } as T),
        format,
        text,
      )
    : String(node.value ?? '');
  const totals = columns.flatMap((item) => {
    const request = summaryRequest(item, state);
    const type = request?.type;
    // The group's own count is already in its caption.
    if (!type || type === 'count') return [];
    const value = node.summary[summaryKey(request)];
    if (value === null || value === undefined) return [];
    return `${item.title}: ${t(`grid.summary.${type}`)}=${formatSummary(item, type, value, { format, text })}`;
  });
  return (
    <div
      {...rowProps(position)}
      className={cx('nq-grid__row nq-grid__row--group', focused && 'is-focused')}
      aria-expanded={expanded}
      aria-level={node.level + 1}
    >
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the grid handles Enter on the cell */}
      <div
        role="gridcell"
        className="nq-grid__group"
        style={{
          width: viewport || undefined,
          paddingInlineStart: INDICATOR_WIDTH + node.level * INDENT_WIDTH,
        }}
        data-nav={`${position.index}:0`}
        tabIndex={isActive ? 0 : -1}
        onDoubleClick={() => api.toggleGroup(node.id)}
        onClick={(event) => {
          if ((event.target as Element).closest('[data-toggle]')) api.toggleGroup(node.id);
        }}
      >
        <span className="nq-grid__group-indicator">
          {focused && <Icon name="caretEnd" size={12} />}
        </span>
        <span className="nq-grid__group-toggle" data-toggle>
          <Icon name={expanded ? 'chevronDown' : 'chevronEnd'} size={14} />
        </span>
        <span className="nq-grid__text">
          {column?.title}: {label || t('grid.blank')}{' '}
          {t('grid.groupCount', { count: format.number(node.count) })}
          {totals.length > 0 && ` ${format.list(totals)}`}
        </span>
      </div>
    </div>
  );
}

export interface EditRowProps<T> {
  /** `null` adds a row. */
  row: T | null;
  initial: Partial<T>;
  /** Column to open first; the first editable one by default. */
  columnId?: string | undefined;
  /** A character typed on the cell replaces its value, like a spreadsheet. */
  typed?: string | undefined;
  position?: Position;
}

/** The row being edited: one live editor at a time, saved as a whole when it is left. */
export function EditRow<T>({ row, initial, columnId, typed, position }: EditRowProps<T>) {
  const context = useGridContext<T>();
  const { api, columns, layout } = context;
  const tui = useMessages(uiMessages);
  const element = useRef<HTMLDivElement>(null);
  const editable = editableColumns(columns, row);
  const order = layout.flatMap((item) =>
    item.column && isEditable(item.column, row) ? item.id : [],
  );
  const [editing, setEditing] = useState(
    columnId && order.includes(columnId) ? columnId : order[0],
  );
  const closed = useRef(false);
  const refocus = useRef(false);
  const typedApplied = useRef(false);

  const form = useForm<Draft>({
    initialValues: createDraft(editable, row ?? initial),
    rules: Object.fromEntries(editable.map(({ field, rules = [] }) => [field, rules])),
    async onSubmit(draft) {
      await api.save(row, draft, refocus.current);
      closed.current = true;
    },
  });

  function cancel(focusCell: boolean) {
    closed.current = true;
    api.stopEdit(focusCell);
  }

  async function finish(focusCell: boolean): Promise<boolean> {
    if (closed.current) return true;
    if (!form.isDirty) {
      cancel(focusCell);
      return true;
    }
    refocus.current = focusCell;
    await form.submit();
    return closed.current;
  }
  const latestFinish = useRef(finish);
  useLayoutEffect(() => {
    latestFinish.current = finish;
  });

  useEffect(() => {
    api.setEditGuard(() => latestFinish.current(false));
    return () => api.setEditGuard(null);
  }, [api]);

  /** Typing over a cell starts with that character instead of the old value. */
  function applyTyped(): boolean {
    const column = columns.find((item) => item.id === columnId);
    if (!typed || !column || column.id !== editing || column.options || column.editor) return false;
    if (column.type === 'string') form.setValue(column.field, typed);
    else if (column.type === 'number' && /\d/.test(typed)) {
      form.setValue(column.field, Number(typed));
    } else return false;
    return true;
  }

  // A layout effect, so focus and value are settled before the next key can arrive.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the edited cell changes
  useLayoutEffect(() => {
    const input = element.current?.querySelector<HTMLInputElement>(
      '[data-editing] input, [data-editing] textarea, [data-editing] button',
    );
    if (!input) return;
    input.focus();
    // Setting the value leaves the caret after it, ready for the following characters.
    const isTyped = !typedApplied.current && applyTyped();
    typedApplied.current = true;
    if (!isTyped && input.type !== 'checkbox') input.select?.();
  }, [editing]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancel(true);
    } else if (event.key === 'Enter' && (event.target as Element).tagName === 'INPUT') {
      event.preventDefault();
      event.stopPropagation();
      void finish(true);
    } else if (event.key === 'Tab') {
      const next = order[order.indexOf(editing ?? '') + (event.shiftKey ? -1 : 1)];
      event.preventDefault();
      if (next) setEditing(next);
      else void finish(true);
    }
  }

  const errorText = (error: RuleError | undefined) =>
    typeof error === 'object' ? tui(error.key, error.values) : error;
  const firstInvalid = editable.find(({ field }) => form.errors[field]);
  const problem = firstInvalid
    ? `${firstInvalid.title}: ${errorText(form.errors[firstInvalid.field])}`
    : form.submitError !== null
      ? form.submitError || tui('ui.submitFailed')
      : null;

  return (
    <div
      {...(position ? rowProps(position) : { role: 'row' })}
      ref={element}
      className={cx('nq-grid__row nq-grid__row--edit', !position && 'nq-grid__row--new')}
      onKeyDown={onKeyDown}
      onBlur={() => {
        // Moving between cells blurs too: decide once the new focus has settled.
        setTimeout(() => {
          const inside = element.current?.contains(document.activeElement);
          if (element.current && !inside) void latestFinish.current(false);
        });
      }}
    >
      {layout.map((item, index) => {
        const column = item.column;
        const canEdit = Boolean(column && isEditable(column, row));
        const isEditing = canEdit && item.id === editing;
        const error = column ? form.errors[column.field] : undefined;
        return (
          <Cell
            key={item.id}
            layout={item}
            role="gridcell"
            aria-colindex={index + 1}
            tabIndex={-1}
            data-editing={isEditing || undefined}
            className={cx(error && 'is-invalid')}
            onClick={() => {
              if (canEdit) setEditing(item.id);
            }}
          >
            {item.kind === 'indicator' && (
              <Icon name={problem ? 'alert' : row ? 'pencil' : 'star'} size={12} />
            )}
            {column &&
              (isEditing ? (
                <ColumnEditor
                  column={column}
                  control={{
                    value: form.values[column.field],
                    onValueChange: (value) => form.setValue(column.field, value),
                    onBlur: () => form.touch(column.field),
                    invalid: Boolean(error),
                    readOnly: form.isSubmitting,
                    'aria-label': error ? `${column.title}: ${errorText(error)}` : column.title,
                  }}
                />
              ) : canEdit ? (
                // Rendered as text only: a custom `render` expects a saved row.
                cellContent(
                  { ...column, render: undefined } as unknown as ResolvedColumn<T>,
                  (row ?? initial) as T,
                  form.values[column.field],
                  context,
                )
              ) : (
                row && cellContent(column, row, getValue(row, column.field), context)
              ))}
          </Cell>
        );
      })}
      {problem && (
        <div className="nq-grid__problem" role="alert">
          <Icon name="alert" size={14} />
          {problem}
        </div>
      )}
    </div>
  );
}

/** Stands in for a row that is being fetched. */
export function LoadingRow({ isActive, ...position }: Position & { isActive: boolean }) {
  const { t, viewport } = useGridContext();
  return (
    <div {...rowProps(position)} className="nq-grid__row nq-grid__row--loading" aria-busy="true">
      <div
        role="gridcell"
        className="nq-grid__group"
        style={{ width: viewport || undefined, paddingInlineStart: INDICATOR_WIDTH + 12 }}
        data-nav={`${position.index}:0`}
        tabIndex={isActive ? 0 : -1}
        aria-label={t('grid.loading')}
      >
        <span className="nq-grid__skeleton" />
      </div>
    </div>
  );
}
