import {
  createFormatter,
  createTranslator,
  type Direction,
  type Formatter,
  type LocaleSettings,
  type MessageCatalog,
  type Translate,
} from '@nasaq/core';
import { createContext, useContext, useMemo } from 'react';

export type ThemeName = 'light' | 'dark' | 'system';
/** `compact` is the desktop density; `comfortable` suits touch screens. */
export type Density = 'comfortable' | 'compact';
/** `fluent` is rounded and layered; `office` is flat and square. */
export type SkinName = 'fluent' | 'office';
export type AccentName = 'blue' | 'green' | 'purple' | 'red' | 'graphite';

export const skins: readonly SkinName[] = ['fluent', 'office'];
export const accents: readonly AccentName[] = ['blue', 'green', 'purple', 'red', 'graphite'];

export interface NasaqSettings extends LocaleSettings {
  theme: ThemeName;
  density: Density;
  skin: SkinName;
  accent: AccentName;
}

export interface NasaqContextValue {
  settings: NasaqSettings;
  updateSettings(changes: Partial<NasaqSettings>): void;
  /** `system` resolved to what is on screen. */
  resolvedTheme: 'light' | 'dark';
  dir: Direction;
  format: Formatter;
  messages: Readonly<Record<string, string>>;
}

const fallbackSettings: NasaqSettings = {
  locale: 'en',
  theme: 'light',
  density: 'compact',
  skin: 'fluent',
  accent: 'blue',
};

/** Components also work without a provider, in English, which keeps tests short. */
export const NasaqContext = createContext<NasaqContextValue>({
  settings: fallbackSettings,
  updateSettings: () => {},
  resolvedTheme: 'light',
  dir: 'ltr',
  format: createFormatter(fallbackSettings),
  messages: {},
});

export function useNasaq(): NasaqContextValue {
  return useContext(NasaqContext);
}

export function useFormat(): Formatter {
  return useContext(NasaqContext).format;
}

export function useMessages<K extends string>(catalog: MessageCatalog<K>): Translate<K> {
  const { settings, messages } = useContext(NasaqContext);
  return useMemo(
    () => createTranslator(catalog, settings.locale, messages),
    [catalog, settings.locale, messages],
  );
}
