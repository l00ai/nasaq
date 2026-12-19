/** Reads `row.customer.name` for `"customer.name"`; a literal key with dots wins. */
export function getValue(row: unknown, field: string): unknown {
  if (row === null || typeof row !== 'object') return undefined;
  const record = row as Record<string, unknown>;
  if (!field.includes('.') || field in record) return record[field];
  let current: unknown = record;
  for (const part of field.split('.')) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function isEmptyValue(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === '' ||
    (typeof value === 'number' && Number.isNaN(value)) ||
    (Array.isArray(value) && value.length === 0)
  );
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses dates without the classic off-by-one: `new Date("2026-01-05")` is UTC midnight,
 * which is the previous day west of Greenwich. Date-only strings are read as local days.
 */
export function toDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') return toDate(new Date(value));
  if (typeof value !== 'string' || value === '') return null;
  const match = DATE_ONLY.exec(value);
  if (!match) return toDate(new Date(value));
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  // Reject overflow such as 2026-02-31, which Date would silently roll forward.
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

/** Local calendar day as `YYYY-MM-DD`. Sorts and compares correctly as a string. */
export function toDateKey(value: unknown): string | null {
  const date = toDate(value);
  if (!date) return null;
  const pad = (n: number, size = 2) => String(n).padStart(size, '0');
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
