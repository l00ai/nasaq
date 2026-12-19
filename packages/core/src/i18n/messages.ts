import { languageOf } from './locale';

/** A package's strings. English is the reference; other languages must cover every key. */
export type MessageCatalog<K extends string> = { en: Record<K, string> } & Record<
  string,
  Record<K, string>
>;

export type MessageValues = Record<string, string | number>;
export type Translate<K extends string> = (key: K, values?: MessageValues) => string;

export function defineMessages<K extends string>(
  en: Record<K, string>,
  others: Record<string, Record<NoInfer<K>, string>>,
): MessageCatalog<K> {
  return { ...others, en };
}

/** `overrides` lets an application reword a string or add a language without a fork. */
export function createTranslator<K extends string>(
  catalog: MessageCatalog<K>,
  locale: string,
  overrides: Readonly<Record<string, string>> = {},
): Translate<K> {
  const messages = catalog[languageOf(locale)] ?? catalog.en;
  return (key, values) => {
    const template = overrides[key] ?? messages[key];
    if (!values) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      name in values ? String(values[name]) : match,
    );
  };
}
