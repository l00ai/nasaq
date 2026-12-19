export type Direction = 'ltr' | 'rtl';

export interface LocaleSettings {
  /** BCP 47 tag such as `ar`, `ar-JO` or `en-US`. */
  locale: string;
  /** ISO 4217 code used by `currency()`. */
  currency?: string;
  /** Digit shapes. `latn` is 123, `arab` is ١٢٣. */
  numberingSystem?: 'latn' | 'arab';
}

const RTL_LANGUAGES = new Set(['ar', 'fa', 'he', 'ur', 'ps', 'ckb', 'sd', 'ug', 'yi']);

export function languageOf(locale: string): string {
  return locale.split('-')[0]?.toLowerCase() ?? locale;
}

export function directionOf(locale: string): Direction {
  return RTL_LANGUAGES.has(languageOf(locale)) ? 'rtl' : 'ltr';
}
