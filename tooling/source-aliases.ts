import { fileURLToPath } from 'node:url';

const packages = ['core', 'ui', 'grid', 'charts', 'pivot', 'reports', 'layout', 'server'];
const source = (path: string) => fileURLToPath(new URL(`../packages/${path}`, import.meta.url));

/** Resolves the library to its source, so edits hot-reload without a build. */
export const sourceAliases = packages.flatMap((name) => [
  { find: new RegExp(`^@nasaq/${name}/(\\w+\\.css)$`), replacement: source(`${name}/src/$1`) },
  { find: new RegExp(`^@nasaq/${name}$`), replacement: source(`${name}/src/index.ts`) },
]);
