import {
  type FilterCondition,
  type FilterExpression,
  isEmptyValue,
  isFilterGroup,
  normalizeText,
  type SearchDescriptor,
  type SortDescriptor,
  type SummaryDescriptor,
  toDateKey,
} from '@nasaq/core';
import { QueryError } from './errors';
import { capabilitiesOf, type FieldDefinition, type ResourceDefinition } from './resource';
import { alias, join, raw, type Sql, sql } from './sql';

/*
 * Every value is bound as text and cast in the query. Drivers disagree about how they
 * send numbers, dates and lists; all of them agree about text.
 */
const textValue = (value: unknown): Sql => sql`${String(value)}::text`;

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCharCode(from + i)).join('');

/** The same folding as `normalizeText`, done by the database. */
const FOLD_FROM = `\u0671\u0649\u06cc\u0629\u06a9${range(0x0660, 0x0669)}${range(0x06f0, 0x06f9)}`;
const FOLD_TO = '\u0627\u064a\u064a\u0647\u064301234567890123456789';
const FOLD_DROP = `\u0640\u0670${range(0x0610, 0x061a)}${range(0x064b, 0x065f)}${range(0x0300, 0x036f)}`;

export interface CompileOptions {
  /** Where a day begins and ends, e.g. `Asia/Amman`. */
  timeZone: string;
}

/** Writes the parts of a query for one resource. Field names only select definitions. */
export class Compiler {
  readonly #resource: ResourceDefinition<unknown>;
  readonly #timeZone: string;

  constructor(resource: ResourceDefinition<unknown>, { timeZone }: CompileOptions) {
    this.#resource = resource;
    this.#timeZone = timeZone;
  }

  field(name: string): FieldDefinition {
    if (!Object.hasOwn(this.#resource.fields, name)) throw new QueryError('UNKNOWN_FIELD', name);
    return this.#resource.fields[name] as FieldDefinition;
  }

  expression(field: FieldDefinition): Sql {
    return typeof field.sql === 'string' ? raw(field.sql) : field.sql;
  }

  /** Text with "nothing" as NULL: an empty string counts as empty, as in the browser. */
  #text(field: FieldDefinition): Sql {
    return sql`NULLIF((${this.expression(field)})::text, '')`;
  }

  /** The fold tables are fixed text without quotes, so they can be part of the query. */
  #folded(field: FieldDefinition): Sql {
    const from = raw(`'${FOLD_FROM}${FOLD_DROP}'`);
    const to = raw(`'${FOLD_TO}'`);
    return sql`BTRIM(LOWER(TRANSLATE(NORMALIZE((${this.expression(field)})::text, NFD), ${from}, ${to})))`;
  }

  /** The calendar day, in the configured time zone. */
  day(field: FieldDefinition): Sql {
    const value = this.expression(field);
    const zone = textValue(this.#timeZone);
    if (field.storage === 'timestamp') {
      return sql`((${value}) AT TIME ZONE 'UTC' AT TIME ZONE ${zone})::date`;
    }
    if (field.storage === 'timestamptz') return sql`((${value}) AT TIME ZONE ${zone})::date`;
    return sql`(${value})::date`;
  }

  /** The instant a day begins, in the column's own terms, so an index can be used. */
  #dayStart(field: FieldDefinition, key: string, offset: 0 | 1): Sql {
    const day = sql`(${textValue(key)}::date + ${raw(String(offset))})`;
    const zone = textValue(this.#timeZone);
    if (field.storage === 'timestamp') {
      return sql`(${day}::timestamp AT TIME ZONE ${zone} AT TIME ZONE 'UTC')`;
    }
    if (field.storage === 'timestamptz') return sql`(${day}::timestamp AT TIME ZONE ${zone})`;
    return day;
  }

  condition(condition: FilterCondition): Sql {
    const { field: name, op, value, exact } = condition;
    const field = this.field(name);
    if (!capabilitiesOf(field).operators.includes(op)) {
      throw new QueryError('UNSUPPORTED_FILTER', `${name} ${op}`);
    }
    if (field.filter) return field.filter(condition);
    if (op === 'isEmpty') return sql`${this.#empty(field)}`;
    if (op === 'isNotEmpty') return sql`NOT ${this.#empty(field)}`;
    if (op === 'in') {
      const values = Array.isArray(value) ? value : [value];
      const filled = values.filter((item) => !isEmptyValue(item));
      const parts = [
        ...(filled.length > 0 ? [this.#oneOf(field, name, filled, exact)] : []),
        ...(filled.length < values.length ? [this.#empty(field)] : []),
      ];
      return parts.length > 0 ? sql`(${join(parts, ' OR ')})` : raw('FALSE');
    }
    if (op === 'between') {
      const [from, to] = Array.isArray(value) ? value : [];
      const parts = [
        ...(isEmptyValue(from) ? [] : [this.#compare(field, name, 'gte', from)]),
        ...(isEmptyValue(to) ? [] : [this.#compare(field, name, 'lte', to)]),
      ];
      return parts.length > 0 ? sql`(${join(parts, ' AND ')})` : sql`NOT ${this.#empty(field)}`;
    }
    if (op === 'eq' || op === 'neq') {
      const equal = isEmptyValue(value)
        ? this.#empty(field)
        : this.#oneOf(field, name, [value], exact);
      // Rows without a value are "not equal" too, so NULL must not drop them.
      return op === 'eq' ? equal : sql`(${equal}) IS NOT TRUE`;
    }
    if (op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte') {
      return isEmptyValue(value) ? raw('FALSE') : this.#compare(field, name, op, value);
    }
    const needle = textValue(normalizeText(value));
    const text = sql`COALESCE(${this.#folded(field)}, '')`;
    if (op === 'contains') return sql`POSITION(${needle} IN ${text}) > 0`;
    if (op === 'notContains') return sql`POSITION(${needle} IN ${text}) = 0`;
    if (op === 'startsWith') return sql`STARTS_WITH(${text}, ${needle})`;
    return sql`RIGHT(${text}, LENGTH(${needle})) = ${needle}`;
  }

  #empty(field: FieldDefinition): Sql {
    return field.type === 'string'
      ? sql`(${this.#text(field)} IS NULL)`
      : sql`((${this.expression(field)}) IS NULL)`;
  }

  #oneOf(field: FieldDefinition, name: string, values: readonly unknown[], exact = false): Sql {
    if (field.type === 'date') {
      // A range for each day instead of a function on the column keeps indexes useful.
      const days = values.map((value) => {
        const key = dayKey(name, value);
        const column = this.expression(field);
        return sql`((${column}) >= ${this.#dayStart(field, key, 0)} AND (${column}) < ${this.#dayStart(field, key, 1)})`;
      });
      return sql`(${join(days, ' OR ')})`;
    }
    const items = join(
      values.map((value) => this.#value(field, name, value, exact)),
      ', ',
    );
    const column =
      field.type !== 'string'
        ? sql`(${this.expression(field)})`
        : exact
          ? this.#text(field)
          : this.#folded(field);
    return sql`${column} IN (${items})`;
  }

  #compare(
    field: FieldDefinition,
    name: string,
    op: 'gt' | 'gte' | 'lt' | 'lte',
    value: unknown,
  ): Sql {
    const column = sql`(${this.expression(field)})`;
    if (field.type === 'date') {
      const key = dayKey(name, value);
      if (op === 'gte') return sql`${column} >= ${this.#dayStart(field, key, 0)}`;
      if (op === 'lt') return sql`${column} < ${this.#dayStart(field, key, 0)}`;
      if (op === 'gt') return sql`${column} >= ${this.#dayStart(field, key, 1)}`;
      return sql`${column} < ${this.#dayStart(field, key, 1)}`;
    }
    const sign = raw({ gt: '>', gte: '>=', lt: '<', lte: '<=' }[op]);
    return sql`${column} ${sign} ${this.#value(field, name, value, false)}`;
  }

  #value(field: FieldDefinition, name: string, value: unknown, exact: boolean): Sql {
    if (field.type === 'number') {
      const number = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(number)) throw new QueryError('INVALID_VALUE', name);
      return sql`${textValue(number)}::numeric`;
    }
    if (field.type === 'boolean') {
      if (typeof value !== 'boolean') throw new QueryError('INVALID_VALUE', name);
      return raw(value ? 'TRUE' : 'FALSE');
    }
    return textValue(exact ? value : normalizeText(value));
  }

  filter(expression: FilterExpression): Sql {
    if (!isFilterGroup(expression)) return this.condition(expression);
    if (expression.filters.length === 0) return raw('TRUE');
    const parts = expression.filters.map((child) => this.filter(child));
    return sql`(${join(parts, expression.logic === 'and' ? ' AND ' : ' OR ')})`;
  }

  search({ text, fields }: SearchDescriptor): Sql | null {
    const words = normalizeText(text).split(/\s+/).filter(Boolean);
    if (words.length === 0) return null;
    const searched = fields
      .map((name) => this.field(name))
      .filter((field) => capabilitiesOf(field).searchable);
    const wordFound = (word: string) =>
      sql`(${join(
        searched.map(
          (field) => sql`POSITION(${textValue(word)} IN COALESCE(${this.#folded(field)}, '')) > 0`,
        ),
        ' OR ',
      )})`;
    const also = this.#resource.searchAlso?.(text);
    const parts = [
      ...(searched.length > 0 ? [join(words.map(wordFound), ' AND ')] : []),
      ...(also ? [sql`(${also})`] : []),
    ];
    return parts.length > 0 ? join(parts, ' OR ') : raw('FALSE');
  }

  where(options: { filter?: FilterExpression; search?: SearchDescriptor }): Sql {
    const parts = [
      ...(this.#resource.where ?? []).filter((part): part is Sql =>
        Boolean(part && isFilled(part)),
      ),
      ...(options.filter ? [this.filter(options.filter)] : []),
      ...(options.search ? [this.search(options.search)] : []),
    ].filter((part): part is Sql => part !== null);
    return parts.length > 0
      ? sql`WHERE ${join(
          parts.map((part) => sql`(${part})`),
          ' AND ',
        )}`
      : raw('');
  }

  orderBy(sort: readonly SortDescriptor[]): Sql {
    const chosen = sort.length > 0 ? sort : (this.#resource.defaultSort ?? []);
    const { key } = this.#resource;
    const parts = chosen.map(({ field: name, dir }) => {
      const field = this.field(name);
      if (!capabilitiesOf(field).sortable) throw new QueryError('UNSUPPORTED_SORT', name);
      const value = field.type === 'string' ? this.#text(field) : this.expression(field);
      // Empty values stay last in both directions, as in the browser.
      return sql`${value} ${raw(dir === 'desc' ? 'DESC' : 'ASC')} NULLS LAST`;
    });
    if (!chosen.some((item) => item.field === key)) parts.push(this.expression(this.field(key)));
    return sql`ORDER BY ${join(parts, ', ')}`;
  }

  /** Amounts leave as text: a database number can hold more than JSON can carry. */
  summary({ field: name, type }: SummaryDescriptor): Sql {
    const field = this.field(name);
    if (type === 'count') return sql`COUNT(*) FILTER (WHERE NOT ${this.#empty(field)})::text`;
    if (field.type !== 'number') throw new QueryError('UNSUPPORTED_SUMMARY', `${type} of ${name}`);
    const value = this.expression(field);
    if (type === 'sum') return sql`COALESCE(SUM(${value}), 0)::text`;
    return sql`${raw(type.toUpperCase())}(${value})::text`;
  }

  summaries(list: readonly SummaryDescriptor[]): Sql[] {
    return list.map((item, index) => sql`${this.summary(item)} AS ${alias(`s${index}`)}`);
  }

  groupKey(name: string): Sql {
    const field = this.field(name);
    if (!capabilitiesOf(field).groupable) throw new QueryError('UNSUPPORTED_GROUP', name);
    if (field.type === 'date') return sql`${this.day(field)}::text`;
    return field.type === 'string' ? this.#text(field) : this.expression(field);
  }

  columns(): Sql {
    const parts = Object.entries(this.#resource.fields)
      .filter(([name, field]) => !field.internal || name === this.#resource.key)
      .map(([name, field]) => sql`${this.#output(field)} AS ${alias(name)}`);
    return join(parts, ', ');
  }

  #output(field: FieldDefinition): Sql {
    const value = this.expression(field);
    if (field.type === 'number') return sql`(${value})::text`;
    if (field.type !== 'date') return value;
    // ISO 8601 with its zone, so that any client reads the same instant.
    const iso = raw(`'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`);
    if (field.storage === 'timestamp') return sql`TO_CHAR(${value}, ${iso})`;
    if (field.storage === 'timestamptz') return sql`TO_CHAR((${value}) AT TIME ZONE 'UTC', ${iso})`;
    return sql`(${value})::date::text`;
  }

  from(): Sql {
    const { from } = this.#resource;
    return typeof from === 'string' ? raw(from) : from;
  }
}

/** `Prisma.empty` is a fragment too, and must not leave a dangling AND. */
const isFilled = (part: Sql) => part.values.length > 0 || part.strings.join('').trim() !== '';

function dayKey(name: string, value: unknown): string {
  const key = toDateKey(value);
  if (!key) throw new QueryError('INVALID_VALUE', name);
  return key;
}
