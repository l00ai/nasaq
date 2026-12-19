const ARABIC_MARKS = /[\u0610-\u061a\u064b-\u065f\u0670\u0640]/g;
const LATIN_MARKS = /[\u0300-\u036f]/g;

/** Converts Arabic-Indic and Persian digits to ASCII digits. */
export function toLatinDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 0xf));
}

/**
 * Folds text for matching so that what people type finds what is stored: case, accents,
 * tashkeel, tatweel, hamza forms, taa marbuta, alef maqsura and digit shapes are ignored.
 */
export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return toLatinDigits(String(value))
    .replace(ARABIC_MARKS, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0624/g, '\u0648')
    .replace(/[\u0626\u0649\u06cc]/g, '\u064a')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u06a9/g, '\u0643')
    .normalize('NFD')
    .replace(LATIN_MARKS, '')
    .toLowerCase()
    .trim();
}
