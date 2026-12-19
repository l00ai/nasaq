import '@fontsource-variable/noto-sans-arabic';
import '@nasaq/ui/base.css';
import '@nasaq/ui/styles.css';
import '@nasaq/grid/styles.css';
import '@nasaq/charts/styles.css';
import '@nasaq/pivot/styles.css';
import '@nasaq/reports/styles.css';
import '@nasaq/layout/styles.css';
import './app.css';

import { NasaqProvider } from '@nasaq/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app';
import { defaults, settingsKey } from './settings';

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <NasaqProvider storageKey={settingsKey} defaults={defaults}>
      <App />
    </NasaqProvider>
  </StrictMode>,
);
