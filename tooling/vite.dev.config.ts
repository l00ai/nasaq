import { fileURLToPath } from 'node:url';
import { mergeConfig } from 'vite';
import starter from '../templates/starter/vite.config.ts';
import { sourceAliases } from './source-aliases.ts';

/** The starter app on top of live library source: edit a package, see it immediately. */
export default mergeConfig(starter, {
  root: fileURLToPath(new URL('../templates/starter', import.meta.url)),
  resolve: { alias: sourceAliases, dedupe: ['react', 'react-dom'] },
  server: { port: 5173, strictPort: true },
});
