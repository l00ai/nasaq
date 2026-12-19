import { createFormatter, directionOf } from '@nasaq/core';
import { type ReactNode, useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { ConfirmProvider } from '../overlays/confirm';
import { ToastProvider } from '../overlays/toast';
import { NasaqContext, type NasaqContextValue, type NasaqSettings } from './context';

export interface NasaqProviderProps {
  children: ReactNode;
  /** Used until the person changes something. */
  defaults?: Partial<NasaqSettings>;
  /** Decided by the application. These win over `defaults` and over what is remembered. */
  settings?: Partial<NasaqSettings>;
  /**
   * For adding components to an existing application: language, theme and fonts apply to
   * this provider's children only, and `<html>` is left alone.
   */
  embedded?: boolean;
  /** Remembers the person's choices in localStorage under this key. */
  storageKey?: string;
  /** Rewords any built-in string, e.g. `{ 'grid.search': 'Find' }`. */
  messages?: Readonly<Record<string, string>>;
}

const NO_MESSAGES = {};
const DARK_QUERY = '(prefers-color-scheme: dark)';

function readStored(storageKey: string | undefined): Partial<NasaqSettings> {
  if (!storageKey) return {};
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Partial<NasaqSettings>;
  } catch {
    return {};
  }
}

function useSystemDark(): boolean {
  const [dark, setDark] = useState(() => globalThis.matchMedia?.(DARK_QUERY).matches ?? false);
  useLayoutEffect(() => {
    const query = globalThis.matchMedia?.(DARK_QUERY);
    if (!query) return;
    const update = () => setDark(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return dark;
}

export function NasaqProvider({
  children,
  defaults,
  settings: forced,
  embedded = false,
  storageKey,
  messages = NO_MESSAGES,
}: NasaqProviderProps) {
  const [chosen, setSettings] = useState<NasaqSettings>(() => ({
    locale: 'ar',
    theme: 'system',
    density: 'compact',
    skin: 'fluent',
    accent: 'blue',
    ...defaults,
    ...readStored(storageKey),
  }));
  const forcedKey = JSON.stringify(forced);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `forced` is compared by content
  const settings = useMemo(() => ({ ...chosen, ...forced }), [chosen, forcedKey]);
  const systemDark = useSystemDark();
  const { locale, currency, numberingSystem, theme, density, skin, accent } = settings;
  const resolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
  const dir = directionOf(locale);

  const updateSettings = useCallback(
    (changes: Partial<NasaqSettings>) => {
      setSettings((previous) => ({ ...previous, ...changes }));
      if (!storageKey) return;
      try {
        const stored = { ...readStored(storageKey), ...changes };
        localStorage.setItem(storageKey, JSON.stringify(stored));
      } catch {
        // Private mode or a full quota: the choice still applies to this visit.
      }
    },
    [storageKey],
  );

  useLayoutEffect(() => {
    if (embedded) return;
    const root = document.documentElement;
    root.lang = locale;
    root.dir = dir;
    root.dataset.theme = resolvedTheme;
    root.dataset.density = density;
    root.dataset.skin = skin;
    root.dataset.accent = accent;
  }, [embedded, locale, dir, resolvedTheme, density, skin, accent]);

  const format = useMemo(
    () =>
      createFormatter({
        locale,
        ...(currency ? { currency } : {}),
        ...(numberingSystem ? { numberingSystem } : {}),
      }),
    [locale, currency, numberingSystem],
  );
  const value = useMemo<NasaqContextValue>(
    () => ({ settings, updateSettings, resolvedTheme, dir, format, messages }),
    [settings, updateSettings, resolvedTheme, dir, format, messages],
  );

  const content = (
    <ToastProvider>
      <ConfirmProvider>{children}</ConfirmProvider>
    </ToastProvider>
  );
  return (
    <NasaqContext value={value}>
      {embedded ? (
        <div
          className="nq-root"
          lang={locale}
          dir={dir}
          data-theme={resolvedTheme}
          data-density={density}
          data-skin={skin}
          data-accent={accent}
        >
          {content}
        </div>
      ) : (
        content
      )}
    </NasaqContext>
  );
}
