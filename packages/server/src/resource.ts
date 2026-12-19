import {
  FIELD_OPERATORS,
  type FieldCapabilities,
  type FilterCondition,
  type FilterOperator,
  type SortDescriptor,
} from '@nasaq/core';
import type { Sql } from './sql';

/** How a date is stored. `timestamp` has no zone and holds UTC, as Prisma writes it. */
export type DateStorage = 'date' | 'timestamp' | 'timestamptz';

export interface FieldDefinition {
  /** A column or any expression, e.g. `i."grandTotal"`. A fragment may carry values. */
  sql: string | Sql;
  type: FieldCapabilities['type'];
  /** Required for dates that carry a time. */
  storage?: DateStorage;
  sortable?: boolean;
  filterable?: boolean;
  groupable?: boolean;
  /** Whether the search box looks here. Defaults to true for text. */
  searchable?: boolean;
  /** Can be filtered, sorted or summarized, but is not sent with the rows. */
  internal?: boolean;
  /** Replaces the usual comparison, for relations that are not a single column. */
  filter?(condition: FilterCondition): Sql;
  /** The comparisons `filter` understands. */
  operators?: readonly FilterOperator[];
}

export interface ResourceDefinition<Row = Record<string, unknown>> {
  /** What follows FROM: a table or joins, with aliases the fields refer to. */
  from: string | Sql;
  /** The field that identifies a row. It also settles ties, so pages never overlap. */
  key: string;
  fields: Readonly<Record<string, FieldDefinition>>;
  /**
   * Always applied, whatever the client asks: branch, tenant, soft delete. This is where
   * permissions on rows belong.
   */
  where?: readonly (Sql | null | undefined)[];
  defaultSort?: readonly SortDescriptor[];
  /**
   * More places where the search box looks, besides the searchable fields on screen: codes
   * in another table, the name in another language.
   */
  searchAlso?(text: string): Sql | null;
  /** Adds what SQL cannot reach, such as data from another system. Runs on one page. */
  map?(rows: Record<string, unknown>[]): Row[] | Promise<Row[]>;
}

export function capabilitiesOf(field: FieldDefinition): FieldCapabilities {
  const isPlain = field.type !== 'json';
  const operators = field.filter ? (field.operators ?? ['eq']) : FIELD_OPERATORS[field.type];
  return {
    type: field.type,
    sortable: field.sortable ?? isPlain,
    groupable: field.groupable ?? isPlain,
    searchable: field.searchable ?? field.type === 'string',
    operators: field.filterable === false ? [] : (field.operators ?? operators),
  };
}
