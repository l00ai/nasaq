# Getting started

[Getting started](getting-started.md) · [Data](data.md) · [Grid](grid.md) · [Pivot](pivot.md) · [Reports and charts](reports-and-charts.md) · [Forms and layout](forms-and-layout.md) · [Theming and languages](theming.md) · [Architecture](architecture.md)

## What you need

- Node 22.18 or later, and pnpm 11
- React 19.2 or later in the application that uses the library

## Run the template

```bash
git clone https://github.com/l00ai/nasaq.git
cd nasaq
pnpm install
pnpm dev
```

Open http://localhost:5173. The template runs on the library's source, so an edit in `packages/` shows at once.

`pnpm dev:network` opens it to other devices on your network. Anyone there can then read the project's files, so do not use it on a public network.

## Start a new project

```bash
pnpm run create ../my-app
```

This copies the template into a folder of its own and packs the library into `vendor/`. The new project needs neither this repository nor an npm registry. The packages are not published on npm.

To refresh the library in a project later, without touching its own code:

```bash
pnpm run create ../my-app --update
```

## Add it to an existing application

```bash
pnpm run create ../shop/apps/web --add grid
```

`--add` takes any of `core`, `ui`, `grid`, `charts`, `pivot`, `reports`, `layout`, `server`, separated by commas, and brings along what they need. It edits `package.json` and `pnpm-workspace.yaml`, so the application must use pnpm. Then:

```tsx
import '@nasaq/ui/styles.css'; // not base.css, which styles the whole page
import '@nasaq/grid/styles.css';

import { DataGrid } from '@nasaq/grid';
import { NasaqProvider } from '@nasaq/ui';

<NasaqProvider embedded settings={{ locale: 'en', theme: 'light' }}>
  <DataGrid label="Orders" source={orders} columns={orderColumns} />
</NasaqProvider>;
```

- Import the stylesheets from TypeScript as above, not with `@import` in CSS. Otherwise a bundler can go on serving the old styles after an update.
- `embedded` keeps the language, theme and font inside the provider and leaves `<html>` alone.
- To take your application's colors, set the variables on `.nq-root`, such as `--nq-accent: var(--brand)`.
- With Tailwind 4, put this line first in your CSS, before `@import "tailwindcss"`: `@layer theme, base, nq, components, utilities;`
- In Next.js, load the grid with `dynamic(…, { ssr: false })` if you use `storageKey`.

## Your first grid

```tsx
import '@nasaq/ui/base.css';
import '@nasaq/ui/styles.css';
import '@nasaq/grid/styles.css';

import { createArraySource } from '@nasaq/core';
import { DataGrid } from '@nasaq/grid';
import { NasaqProvider } from '@nasaq/ui';
import { createRoot } from 'react-dom/client';

const people = createArraySource(
  [
    { id: 1, name: 'Sara', city: 'Amman', total: 30 },
    { id: 2, name: 'Omar', city: 'Irbid', total: 10 },
  ],
  { key: 'id' },
);

createRoot(document.getElementById('root') as HTMLElement).render(
  <NasaqProvider defaults={{ locale: 'en', currency: 'USD', theme: 'system' }}>
    <DataGrid
      label="People"
      source={people}
      columns={[
        { field: 'name', title: 'Name' },
        { field: 'city', title: 'City' },
        { field: 'total', title: 'Total', type: 'number', format: 'currency', summary: 'sum' },
      ]}
    />
  </NasaqProvider>,
);
```

Next: [where the rows come from](data.md), and [what the grid can do](grid.md).

## Commands

| Command                    | What it does                                          |
| -------------------------- | ----------------------------------------------------- |
| `pnpm dev`                 | The template on the library's source                  |
| `pnpm test`                | All tests                                             |
| `pnpm check`               | Lint, types, documentation examples, tests and builds |
| `pnpm format`              | Formats the code                                      |
| `pnpm run create <folder>` | A new project                                         |
