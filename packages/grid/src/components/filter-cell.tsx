import type { FilterOperator } from '@nasaq/core';
import {
  cx,
  DateField,
  Menu,
  MultiSelect,
  NumberField,
  type OptionValue,
  Select,
  TextField,
} from '@nasaq/ui';
import type { ResolvedColumn } from '../model/columns';
import { isActiveFilter } from '../model/query';
import type { ColumnFilter } from '../types';
import { useGridContext } from './context';
import { Debounced } from './debounced';
import { changeOperator } from './filter-editor';
import { filterOptionsOf, OPERATOR_SIGNS, operatorsOf } from './operators';

/** One cell of the auto filter row. */
export function FilterCell<T>({ column }: { column: ResolvedColumn<T> }) {
  const { state, api, t, text, format } = useGridContext<T>();
  const label = t('grid.filterFor', { column: column.title });
  const commit = (filter: ColumnFilter | null) =>
    api.dispatch({ type: 'filter', id: column.id, filter });
  const current = state.filters[column.id];
  const operators = operatorsOf(column);
  const op = current?.op ?? (operators[0] as FilterOperator);
  const change = (value: unknown) => commit({ op, value });

  const options = filterOptionsOf(column);
  // One possible comparison needs no button to choose it.
  const canChoose = operators.length > 1;

  if (options && op === 'in') {
    return (
      <MultiSelect<OptionValue>
        aria-label={label}
        options={options}
        value={(current?.value as OptionValue[] | undefined) ?? []}
        onValueChange={(value) => commit(value.length > 0 ? { op: 'in', value } : null)}
        placeholder=" "
      />
    );
  }
  if (column.type === 'boolean') {
    const value = Array.isArray(current?.value) ? current.value[0] : current?.value;
    return (
      <Select<boolean>
        aria-label={label}
        clearable
        options={[
          { value: true, label: text.yes },
          { value: false, label: text.no },
        ]}
        value={(value as boolean | undefined) ?? null}
        onValueChange={(next) => commit(next === null ? null : { op: 'eq', value: next })}
        placeholder=" "
      />
    );
  }

  return (
    <div className="nq-grid__filter">
      {canChoose && (
        <Menu
          items={() =>
            operators.map((item) => ({
              label: `${OPERATOR_SIGNS[item]}  ${t(`grid.op.${item}`)}`,
              checked: item === op,
              onSelect: () => commit(changeOperator({ op, value: current?.value }, item)),
            }))
          }
          trigger={(props) => (
            <button
              type="button"
              className={cx(
                'nq-grid__filter-operator',
                current && isActiveFilter(current) && 'is-active',
              )}
              title={t(`grid.op.${op}`)}
              aria-label={`${t('grid.operatorFor', { column: column.title })}: ${t(`grid.op.${op}`)}`}
              {...props}
            >
              {OPERATOR_SIGNS[op]}
            </button>
          )}
        />
      )}
      {op === 'isEmpty' || op === 'isNotEmpty' || op === 'in' || op === 'between' ? (
        // Lists and ranges are edited in the header filter, where there is room for them.
        <span className="nq-grid__filter-note">
          {op === 'in'
            ? format.number((current?.value as unknown[] | undefined)?.length ?? 0)
            : op === 'between'
              ? ((current?.value as unknown[] | null) ?? [])
                  .map((item) => (column.type === 'date' ? format.date(item) : format.number(item)))
                  .join(' – ')
              : t(`grid.op.${op}`)}
        </span>
      ) : options ? (
        <Select<OptionValue>
          aria-label={label}
          clearable
          options={options}
          value={(current?.value as OptionValue | null) ?? null}
          onValueChange={(value) => commit(value === null ? null : { op, value })}
          placeholder=" "
        />
      ) : column.type === 'number' ? (
        <Debounced<number | null>
          value={(current?.value as number | null) ?? null}
          onCommit={change}
        >
          {(value, onChange) => (
            <NumberField aria-label={label} value={value} onValueChange={onChange} />
          )}
        </Debounced>
      ) : column.type === 'date' ? (
        <DateField
          aria-label={label}
          value={(current?.value as string | null) ?? null}
          onValueChange={change}
          placeholder=" "
        />
      ) : (
        <Debounced<string> value={(current?.value as string | null) ?? ''} onCommit={change}>
          {(value, onChange) => (
            <TextField aria-label={label} value={value} onValueChange={onChange} />
          )}
        </Debounced>
      )}
    </div>
  );
}
