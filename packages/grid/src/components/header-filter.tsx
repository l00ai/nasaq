import type { FilterOperator } from '@nasaq/core';
import {
  Alert,
  Button,
  CheckList,
  isOptionSource,
  Popover,
  Select,
  Spinner,
  Tabs,
} from '@nasaq/ui';
import { type RefObject, useEffect, useMemo, useState } from 'react';
import type { ResolvedColumn } from '../model/columns';
import { formatValue } from '../model/display';
import { isActiveFilter } from '../model/query';
import type { DistinctValue } from '../model/values';
import { useGridContext } from './context';
import { Debounced } from './debounced';
import { ConditionValue, changeOperator } from './filter-editor';
import { filterOptionsOf, OPERATOR_SIGNS, offersValues, operatorsOf } from './operators';

interface ListedValue extends DistinctValue {
  key: string;
  label: string;
}

export interface ValueList {
  values: DistinctValue[];
  /** How many there are, when the list had to be cut short. */
  totalCount: number;
}

export interface HeaderFilterProps<T> {
  column: ResolvedColumn<T>;
  anchor: RefObject<Element | null>;
  onClose(): void;
  /** The values other filters leave, so that only those that can match are offered. */
  loadValues(column: ResolvedColumn<T>): Promise<ValueList>;
}

/** The drop-down behind a header's filter button: a value list, then rules. */
export function HeaderFilter<T>({ column, anchor, onClose, loadValues }: HeaderFilterProps<T>) {
  const { state, api, t, format, text } = useGridContext<T>();
  const [values, setValues] = useState<ListedValue[] | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const current = state.filters[column.id];
  const hasValues = offersValues(column);
  const isRule = Boolean(current && current.op !== 'in' && isActiveFilter(current));

  // biome-ignore lint/correctness/useExhaustiveDependencies: loaded once for each opening
  useEffect(() => {
    if (!hasValues) return;
    let closed = false;
    const options = filterOptionsOf(column);
    const choices = options && !isOptionSource(options) ? options : null;
    loadValues(column).then(
      (found) => {
        if (closed) return;
        setTotalCount(found.totalCount);
        setValues(
          found.values.map((item) => ({
            ...item,
            key: JSON.stringify(item.value),
            // Columns with their own format expect a row; one with just this value will do.
            label:
              choices?.find((choice) => choice.value === item.value)?.label ||
              formatValue(column, item.value, { [column.field]: item.value } as T, format, text) ||
              t('grid.blank'),
          })),
        );
      },
      (reason: unknown) => {
        if (!closed) setError(reason instanceof Error ? reason.message : String(reason));
      },
    );
    return () => {
      closed = true;
    };
  }, []);

  const selected = useMemo(
    () =>
      new Set(
        current?.op === 'in'
          ? (current.value as unknown[]).map((item) => JSON.stringify(item))
          : [],
      ),
    [current],
  );

  function apply(keys: Set<string>) {
    const picked = (values ?? []).filter((item) => keys.has(item.key)).map((item) => item.value);
    // Picking everything is the same as not filtering.
    const filter =
      picked.length === 0 || picked.length === totalCount
        ? null
        : ({ op: 'in', value: picked } as const);
    api.dispatch({ type: 'filter', id: column.id, filter });
  }

  const list = error ? (
    <Alert>{error}</Alert>
  ) : values === null ? (
    <div className="nq-grid__loading">
      <Spinner />
    </div>
  ) : (
    <>
      {totalCount > values.length && (
        <p className="nq-header-filter__note">
          {t('grid.firstValues', {
            shown: format.number(values.length),
            total: format.number(totalCount),
          })}
        </p>
      )}
      <CheckList items={values} selected={selected} onSelectedChange={apply} />
    </>
  );

  const operators = operatorsOf(column).filter((op) => op !== 'in');
  const ruleOp = current && current.op !== 'in' ? current.op : (operators[0] as FilterOperator);
  const ruleValue = current && current.op !== 'in' ? current.value : null;
  const rules = (
    <div className="nq-header-filter__rules">
      {operators.length > 1 && (
        <Select
          aria-label={t('grid.operatorFor', { column: column.title })}
          value={ruleOp}
          options={operators.map((op) => ({
            value: op as string,
            label: `${OPERATOR_SIGNS[op]}  ${t(`grid.op.${op}`)}`,
          }))}
          onValueChange={(op) => {
            if (!op) return;
            api.dispatch({
              type: 'filter',
              id: column.id,
              filter: changeOperator({ op: ruleOp, value: ruleValue }, op as FilterOperator),
            });
          }}
        />
      )}
      <Debounced
        value={ruleValue}
        onCommit={(value) =>
          api.dispatch({ type: 'filter', id: column.id, filter: { op: ruleOp, value } })
        }
      >
        {(value, onChange) => (
          <ConditionValue column={column} op={ruleOp} value={value} onChange={onChange} />
        )}
      </Debounced>
    </div>
  );

  return (
    <Popover
      open
      onClose={onClose}
      anchor={anchor}
      role="dialog"
      aria-label={t('grid.filterFor', { column: column.title })}
      className="nq-header-filter"
    >
      {hasValues && operators.length > 0 ? (
        <Tabs
          label={t('grid.filterFor', { column: column.title })}
          defaultValue={isRule ? 'rules' : 'values'}
          items={[
            {
              id: 'values',
              label: t('grid.filterValues'),
              content: <div className="nq-header-filter__values">{list}</div>,
            },
            { id: 'rules', label: t('grid.filterRules'), content: rules },
          ]}
        />
      ) : hasValues ? (
        <div className="nq-header-filter__values">{list}</div>
      ) : (
        rules
      )}
      <div className="nq-header-filter__footer">
        <Button
          size="sm"
          disabled={!current}
          onClick={() => api.dispatch({ type: 'filter', id: column.id, filter: null })}
        >
          {t('grid.clearFilter')}
        </Button>
        <Button size="sm" onClick={onClose}>
          {t('grid.close')}
        </Button>
      </div>
    </Popover>
  );
}
