import { languageOf } from '@nasaq/core';
import { defaults, settingsKey } from '../settings';

function storedLocale(): string {
  try {
    return JSON.parse(localStorage.getItem(settingsKey) ?? '{}').locale ?? defaults.locale;
  } catch {
    return defaults.locale;
  }
}

const isArabic = languageOf(storedLocale()) === 'ar';

/** Sample data is data, not interface text: it takes the language the page was loaded in. */
export const say = (ar: string, en: string) => (isArabic ? ar : en);
