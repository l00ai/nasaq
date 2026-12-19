/** What the application starts with, until the person changes something. */
export const defaults = {
  locale: 'ar',
  currency: 'USD',
  theme: 'light',
  skin: 'fluent',
  accent: 'blue',
} as const;

/** Where their choices are remembered in this browser. */
export const settingsKey = 'app.settings';
