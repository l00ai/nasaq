import { toDate } from '../data/value';
import { type LocaleSettings, languageOf } from './locale';

export type FormatName = 'number' | 'integer' | 'currency' | 'percent' | 'date' | 'dateTime';

/** Languages that write the Arabic comma. */
const ARABIC_COMMA = new Set(['ar', 'fa', 'ur', 'ps', 'ckb', 'sd', 'ug']);

export interface Formatter {
  /** The resolved tag, for building further `Intl` objects. */
  readonly tag: string;
  number(value: unknown, options?: Intl.NumberFormatOptions): string;
  currency(value: unknown, options?: Intl.NumberFormatOptions): string;
  percent(value: unknown, options?: Intl.NumberFormatOptions): string;
  compact(value: unknown, options?: Intl.NumberFormatOptions): string;
  date(value: unknown, options?: Intl.DateTimeFormatOptions): string;
  dateTime(value: unknown): string;
  /** Joins items with the comma of the language. */
  list(items: readonly string[]): string;
  format(value: unknown, name: FormatName): string;
}

export function createFormatter(settings: LocaleSettings): Formatter {
  const { locale, currency = 'USD', numberingSystem = 'latn' } = settings;
  // ar-SA defaults to the Hijri calendar, which must be a choice rather than a surprise.
  const tag = new Intl.Locale(locale, { numberingSystem, calendar: 'gregory' }).toString();
  const numbers = new Map<string, Intl.NumberFormat>();
  const dates = new Map<string, Intl.DateTimeFormat>();

  function number(value: unknown, options: Intl.NumberFormatOptions = {}): string {
    if (value === null || value === undefined || value === '') return '';
    const numeric = Number(value);
    if (Number.isNaN(numeric)) return '';
    const key = JSON.stringify(options);
    let format = numbers.get(key);
    if (!format) {
      format = new Intl.NumberFormat(tag, options);
      numbers.set(key, format);
    }
    if (options.style !== 'currency') return format.format(numeric);
    // "US$" inside right-to-left text is displayed as "$US"; the bare sign has no such problem.
    return format
      .formatToParts(numeric)
      .map(({ type, value: part }) =>
        type === 'currency' ? part.replace(/^[A-Z]+(?=\p{Sc}$)/u, '') : part,
      )
      .join('');
  }

  function date(
    value: unknown,
    options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' },
  ): string {
    const parsed = toDate(value);
    if (!parsed) return '';
    const key = JSON.stringify(options);
    let format = dates.get(key);
    if (!format) {
      format = new Intl.DateTimeFormat(tag, options);
      dates.set(key, format);
    }
    return format.format(parsed);
  }

  const comma = ARABIC_COMMA.has(languageOf(locale)) ? '، ' : ', ';
  const formatter: Formatter = {
    tag,
    number,
    date,
    currency: (value, options) =>
      number(value, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', ...options }),
    percent: (value, options) =>
      number(value, { style: 'percent', maximumFractionDigits: 1, ...options }),
    compact: (value, options) =>
      number(value, { notation: 'compact', maximumFractionDigits: 1, ...options }),
    dateTime: (value) => date(value, { dateStyle: 'medium', timeStyle: 'short' }),
    list: (items) => items.join(comma),
    format(value, name) {
      if (name === 'integer') return number(value, { maximumFractionDigits: 0 });
      return formatter[name](value);
    },
  };
  return formatter;
}
