import { isEmptyValue, type MessageValues } from '@nasaq/core';
import type { uiMessages } from '../messages';

type RuleKey = Extract<keyof (typeof uiMessages)['en'], `ui.rule.${string}`>;

/** Built-in rules return a key, translated at render time so switching language just works. */
export type RuleError = string | { key: RuleKey; values?: MessageValues };

/** Returns an error, or null when the value is acceptable. */
// biome-ignore lint/suspicious/noExplicitAny: a rule is reused across forms of any shape
export type Rule<V, T = any> = (value: V, values: T) => RuleError | null | undefined;

/** Optional fields stay optional: every rule except `required` accepts an empty value. */
const whenFilled =
  <V>(test: (value: V) => boolean, error: RuleError): Rule<V> =>
  (value) =>
    isEmptyValue(value) || test(value) ? null : error;

export const required =
  (message?: string): Rule<unknown> =>
  (value) =>
    isEmptyValue(value) || value === false || (typeof value === 'string' && !value.trim())
      ? (message ?? { key: 'ui.rule.required' })
      : null;

export const email = (message?: string): Rule<string> =>
  whenFilled(
    (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    message ?? { key: 'ui.rule.email' },
  );

export const minLength = (min: number, message?: string): Rule<string> =>
  whenFilled(
    (value) => value.trim().length >= min,
    message ?? { key: 'ui.rule.minLength', values: { min } },
  );

export const maxLength = (max: number, message?: string): Rule<string> =>
  whenFilled(
    (value) => value.length <= max,
    message ?? { key: 'ui.rule.maxLength', values: { max } },
  );

export const min = (limit: number, message?: string): Rule<number | null> =>
  whenFilled(
    (value) => (value as number) >= limit,
    message ?? { key: 'ui.rule.min', values: { min: limit } },
  );

export const max = (limit: number, message?: string): Rule<number | null> =>
  whenFilled(
    (value) => (value as number) <= limit,
    message ?? { key: 'ui.rule.max', values: { max: limit } },
  );

export const pattern = (regex: RegExp, message?: string): Rule<string> =>
  whenFilled((value) => value.search(regex) >= 0, message ?? { key: 'ui.rule.pattern' });

export function firstError<V>(
  rules: readonly Rule<V>[] | undefined,
  value: V,
  values: unknown,
): RuleError | null {
  for (const rule of rules ?? []) {
    const error = rule(value, values);
    if (error) return error;
  }
  return null;
}
