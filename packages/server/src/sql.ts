/**
 * SQL text with its values kept apart. The shape is that of `Prisma.Sql` and
 * `sql-template-tag`, so fragments made by either can be used here directly.
 */
export interface Sql {
  readonly strings: readonly string[];
  readonly values: readonly unknown[];
}

function isSql(value: unknown): value is Sql {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as Sql).strings) &&
    Array.isArray((value as Sql).values)
  );
}

/** `` sql`status = ${value}` ``: values become parameters, nested fragments are inlined. */
export function sql(strings: readonly string[], ...parts: readonly unknown[]): Sql {
  const text = [strings[0] ?? ''];
  const values: unknown[] = [];
  const append = (tail: string) => {
    text[text.length - 1] += tail;
  };
  parts.forEach((part, index) => {
    if (isSql(part)) {
      append(part.strings[0] ?? '');
      part.values.forEach((value, i) => {
        values.push(value);
        text.push(part.strings[i + 1] ?? '');
      });
    } else {
      values.push(part);
      text.push('');
    }
    append(strings[index + 1] ?? '');
  });
  return { strings: text, values };
}

/** Text that goes into the query as it is. Only for text written by a programmer. */
export const raw = (text: string): Sql => ({ strings: [text], values: [] });

export function join(parts: readonly Sql[], separator: string): Sql {
  if (parts.length === 0) return raw('');
  const strings = ['', ...Array<string>(parts.length - 1).fill(separator), ''];
  return sql(strings, ...parts);
}

/** Numbered placeholders, as PostgreSQL drivers expect. */
export function render({ strings, values }: Sql): { text: string; values: unknown[] } {
  const text = strings.reduce((result, part, index) => `${result}$${index}${part}`);
  return { text, values: [...values] };
}

/** An output column name. Doubling quotes is all a quoted identifier needs. */
export const alias = (name: string): Sql => raw(`"${name.replaceAll('"', '""')}"`);
