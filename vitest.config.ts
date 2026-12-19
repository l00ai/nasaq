import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { sourceAliases } from './tooling/source-aliases.ts';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: sourceAliases },
  test: {
    // Headless code stays honest by running without a DOM.
    projects: [
      {
        extends: true,
        test: {
          name: 'core',
          environment: 'node',
          include: ['packages/{core,server}/src/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'react',
          environment: 'jsdom',
          include: ['packages/{ui,grid,charts,pivot,reports,layout}/src/**/*.test.{ts,tsx}'],
          setupFiles: ['tooling/test-setup.ts'],
        },
      },
    ],
  },
});
