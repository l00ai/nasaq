import {
  type FilterCondition,
  type FilterExpression,
  type FilterGroup,
  type FilterOperator,
  isEmptyValue,
  isFilterGroup,
} from '@nasaq/core';
import {
  Button,
  DateField,
  Dialog,
  IconButton,
  MultiSelect,
  NumberField,
  type OptionValue,
  Select,
  TextField,
} from '@nasaq/ui';
import { useState } from 'react';
import type { ResolvedColumn } from '../model/columns';
import { useGridContext } from './context';
import { filterOptionsOf, operatorsOf } from './operators';

/** Removes conditions that were never filled in, and groups left empty by that. */
function prune(expression: FilterExpression): FilterExpression | null {
  if (isFilterGroup(expression)) {
    const filters = expression.filters.flatMap((child) => prune(child) ?? []);
    if (filters.length === 0) return null;
    return filters.length === 1 ? (filters[0] as FilterExpression) : { ...expression, filters };
  }
  const { op, value } = expression;
  if (op === 'isEmpty' || op === 'isNotEmpty') return expression;
  if (op === 'between') {
    return Array.isArray(value) && value.some((item) => !isEmptyValue(item)) ? expression : null;
  }
  return isEmptyValue(value) ? null : expression;
}

function newCondition<T>(column: ResolvedColumn<T>): FilterCondition {
  return {
    field: column.field,
    type: column.type,
    op: operatorsOf(column)[0] as FilterOperator,
    value: null,
  };
}

export interface FilterEditorProps {
  initial: FilterExpression | undefined;
  onApply(expression: FilterExpression | null): void;
  onClose(): void;
}

export function FilterEditor<T>({ initial, onApply, onClose }: FilterEditorProps) {
  const { t, columns } = useGridContext<T>();
  const fields = columns.filter((column) => column.filterable !== false);
  const [root, setRoot] = useState<FilterGroup>(() => {
    if (initial && isFilterGroup(initial)) return initial;
    if (initial) return { logic: 'and', filters: [initial] };
    return { logic: 'and', filters: fields[0] ? [newCondition(fields[0])] : [] };
  });
  const apply = () => onApply(prune(root));
  return (
    <Dialog
      open
      size="lg"
      persistent
      title={t('grid.filterEditorTitle')}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="primary"
            onClick={() => {
              apply();
              onClose();
            }}
          >
            {t('grid.ok')}
          </Button>
          <Button onClick={onClose}>{t('grid.cancel')}</Button>
          <Button onClick={apply}>{t('grid.apply')}</Button>
        </>
      }
    >
      <GroupNode group={root} fields={fields} onChange={setRoot} />
    </Dialog>
  );
}

function GroupNode<T>({
  group,
  fields,
  onChange,
  onRemove,
}: {
  group: FilterGroup;
  fields: ResolvedColumn<T>[];
  onChange(group: FilterGroup): void;
  onRemove?: () => void;
}) {
  const { t } = useGridContext<T>();
  const first = fields[0];
  const add = (child: FilterExpression) =>
    onChange({ ...group, filters: [...group.filters, child] });
  const removeAt = (index: number) =>
    onChange({ ...group, filters: group.filters.toSpliced(index, 1) });
  return (
    <div className="nq-filter-group">
      <div className="nq-filter-group__bar">
        <div className="nq-filter-group__logic">
          <Select
            aria-label={t('grid.logic')}
            value={group.logic}
            options={[
              { value: 'and', label: t('grid.and') },
              { value: 'or', label: t('grid.or') },
            ]}
            onValueChange={(logic) =>
              onChange({ ...group, logic: (logic as FilterGroup['logic'] | null) ?? 'and' })
            }
          />
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon="plus"
          onClick={() => first && add(newCondition(first))}
        >
          {t('grid.addCondition')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon="group"
          onClick={() => first && add({ logic: 'or', filters: [newCondition(first)] })}
        >
          {t('grid.addGroup')}
        </Button>
        {onRemove && (
          <IconButton size="sm" icon="close" label={t('grid.removeCondition')} onClick={onRemove} />
        )}
      </div>
      <div className="nq-filter-group__items">
        {group.filters.map((child, index) => {
          const replace = (next: FilterExpression) =>
            onChange({ ...group, filters: group.filters.with(index, next) });
          return isFilterGroup(child) ? (
            <GroupNode
              // biome-ignore lint/suspicious/noArrayIndexKey: position is a condition's identity
              key={index}
              group={child}
              fields={fields}
              onChange={replace}
              onRemove={() => removeAt(index)}
            />
          ) : (
            <ConditionNode
              // biome-ignore lint/suspicious/noArrayIndexKey: position is a condition's identity
              key={index}
              condition={child}
              fields={fields}
              onChange={replace}
              onRemove={() => removeAt(index)}
            />
          );
        })}
      </div>
    </div>
  );
}

function ConditionNode<T>({
  condition,
  fields,
  onChange,
  onRemove,
}: {
  condition: FilterCondition;
  fields: ResolvedColumn<T>[];
  onChange(condition: FilterCondition): void;
  onRemove(): void;
}) {
  const { t } = useGridContext<T>();
  const column = fields.find((item) => item.field === condition.field);
  return (
    <div className="nq-filter-condition">
      <Select
        aria-label={t('grid.field')}
        value={condition.field}
        options={fields.map((item) => ({ value: item.field as string, label: item.title }))}
        onValueChange={(field) => {
          const next = fields.find((item) => item.field === field);
          if (next) onChange(newCondition(next));
        }}
      />
      <Select
        aria-label={t('grid.operatorFor', { column: column?.title ?? condition.field })}
        value={condition.op}
        options={(column ? operatorsOf(column) : [condition.op]).map((op) => ({
          value: op,
          label: t(`grid.op.${op}`),
        }))}
        onValueChange={(op) => {
          if (op) onChange(changeOperator(condition, op as FilterOperator));
        }}
      />
      <div className="nq-filter-condition__value">
        {column && (
          <ConditionValue
            column={column}
            op={condition.op}
            value={condition.value}
            onChange={(value) => onChange({ ...condition, value })}
          />
        )}
      </div>
      <IconButton size="sm" icon="close" label={t('grid.removeCondition')} onClick={onRemove} />
    </div>
  );
}

/** Keeps what was typed when the new operator can use it. */
export function changeOperator<C extends { op: FilterOperator; value?: unknown }>(
  condition: C,
  op: FilterOperator,
): C {
  const shape = (item: FilterOperator) =>
    item === 'between' ? 'range' : item === 'in' ? 'list' : 'single';
  const from = shape(condition.op);
  const to = shape(op);
  let value = condition.value ?? null;
  if (from !== to) {
    const single = Array.isArray(value) ? (value[0] ?? null) : value;
    value =
      to === 'range'
        ? [single, null]
        : to === 'list'
          ? isEmptyValue(single)
            ? []
            : [single]
          : single;
  }
  return { ...condition, op, value };
}

/** The input that fits a column and operator; shared by the editor and the header filter. */
export function ConditionValue<T>({
  column,
  op,
  value,
  onChange,
}: {
  column: ResolvedColumn<T>;
  op: FilterOperator;
  value: unknown;
  onChange(value: unknown): void;
}) {
  const { t, text } = useGridContext<T>();
  if (op === 'isEmpty' || op === 'isNotEmpty') return null;
  if (op === 'between') {
    const [from, to] = (value as [unknown, unknown] | null) ?? [null, null];
    return (
      <>
        <SingleValue
          column={column}
          label={t('grid.from')}
          value={from}
          onChange={(next) => onChange([next, to ?? null])}
        />
        <SingleValue
          column={column}
          label={t('grid.to')}
          value={to}
          onChange={(next) => onChange([from ?? null, next])}
        />
      </>
    );
  }
  if (op === 'in') {
    const selected = (value as OptionValue[] | null) ?? [];
    const options =
      filterOptionsOf(column) ?? selected.map((item) => ({ value: item, label: String(item) }));
    return (
      <MultiSelect<OptionValue>
        aria-label={t('grid.value')}
        options={options}
        value={selected}
        onValueChange={onChange}
      />
    );
  }
  if (column.type === 'boolean') {
    return (
      <Select<boolean>
        aria-label={t('grid.value')}
        value={value as boolean | null}
        options={[
          { value: true, label: text.yes },
          { value: false, label: text.no },
        ]}
        onValueChange={onChange}
      />
    );
  }
  return <SingleValue column={column} label={t('grid.value')} value={value} onChange={onChange} />;
}

function SingleValue<T>({
  column,
  label,
  value,
  onChange,
}: {
  column: ResolvedColumn<T>;
  label: string;
  value: unknown;
  onChange(value: unknown): void;
}) {
  const common = { 'aria-label': label, placeholder: label, onValueChange: onChange };
  const options = filterOptionsOf(column);
  if (options) {
    return (
      <Select<OptionValue>
        {...common}
        options={options}
        value={(value as OptionValue | null) ?? null}
      />
    );
  }
  if (column.type === 'number') {
    return <NumberField {...common} value={(value as number | null) ?? null} />;
  }
  if (column.type === 'date') {
    return <DateField {...common} value={(value as string | null) ?? null} />;
  }
  return <TextField {...common} value={(value as string | null) ?? ''} />;
}
