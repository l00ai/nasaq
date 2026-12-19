# Nasaq

**English** · [العربية](README.ar.md)

Business UI for React that works the way desktop software does: a ribbon, dockable panels, tabbed documents, and a data grid people can group, filter, total and edit without leaving the keyboard.

![The template: ribbon, docked panels and a grouped grid](docs/images/shell-en.png)

- **Data grid**: grouping by dragging headers, totals, filter row, value lists, a filter editor, in-place editing, master-detail, Excel and CSV export.
- **Any number of rows**: `@nasaq/server` answers the grid from PostgreSQL. Filtering, grouping and totals happen there, and only the rows on screen travel.
- **Pivot grid, printable reports, charts**: from the same data.
- **Arabic and English**: right-to-left layouts, and a search that knows `احمد` is `أحمد`.
- **Yours to shape**: light and dark, two skins, five accents, and CSS variables for your brand.

## Try it

```bash
git clone https://github.com/l00ai/nasaq.git
cd nasaq
pnpm install
pnpm dev
```

Needs Node 22.18 or later and pnpm 11. Open http://localhost:5173.

## Use it

```bash
pnpm run create ../my-app                      # a new project
pnpm run create ../shop/apps/web --add grid    # an existing application
```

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

The packages are not on npm. The command above packs them into your project.

## Documentation

| Guide                                               | About                                           |
| --------------------------------------------------- | ----------------------------------------------- |
| [Getting started](docs/en/getting-started.md)       | Installing, new and existing projects, updating |
| [Data](docs/en/data.md)                             | Memory, REST, any backend, and PostgreSQL       |
| [Grid](docs/en/grid.md)                             | Columns, editing, master-detail, shortcuts      |
| [Pivot](docs/en/pivot.md)                           | Cross-tabulated summaries                       |
| [Reports and charts](docs/en/reports-and-charts.md) | A4 reports, charts, KPI tiles                   |
| [Forms and layout](docs/en/forms-and-layout.md)     | Forms, dialogs, the desktop shell               |
| [Theming and languages](docs/en/theming.md)         | Skins, colors, Arabic and English               |
| [Architecture](docs/en/architecture.md)             | How it is built, and why                        |

## Packages

| Package          | What is in it                                                            |
| ---------------- | ------------------------------------------------------------------------ |
| `@nasaq/core`    | Data sources, filtering, sorting, grouping, formatting, export. No React |
| `@nasaq/ui`      | Themes, inputs, forms, dialogs, menus                                    |
| `@nasaq/grid`    | The data grid                                                            |
| `@nasaq/pivot`   | The pivot grid                                                           |
| `@nasaq/charts`  | Bars, lines, areas, donuts, KPI tiles                                    |
| `@nasaq/reports` | Grouped reports on A4 pages                                              |
| `@nasaq/layout`  | Application frame, ribbon, docking, tabbed documents                     |
| `@nasaq/server`  | Answers the grid from PostgreSQL                                         |

## Status

Version 0.1: names and options may still change.

## License

[Apache 2.0](LICENSE)
