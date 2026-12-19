# Architecture

[Getting started](getting-started.md) · [Data](data.md) · [Grid](grid.md) · [Pivot](pivot.md) · [Reports and charts](reports-and-charts.md) · [Forms and layout](forms-and-layout.md) · [Theming and languages](theming.md) · [Architecture](architecture.md)

```
core  ←  ui  ←  grid
              ←  charts
              ←  pivot
              ←  reports
              ←  layout
                    ↑
            templates/starter

core  ←  server   (Node only, no React)
```

A package depends only on what stands before it. `grid`, `charts`, `pivot`, `reports` and `layout` do not know one another; connecting them is the application's job. pnpm refuses an import that `package.json` does not declare.

## Where code goes

| You want                              | Put it in                                                   |
| ------------------------------------- | ----------------------------------------------------------- |
| Data or formatting logic without a UI | `packages/core`                                             |
| A general input or element            | `packages/ui`                                               |
| A grid feature                        | Logic in `packages/grid/src/model`, display in `components` |
| To turn grid requests into SQL        | `packages/server`                                           |
| A screen                              | The application, not the library                            |

To add a page to the template, add it to `navigation`, `icons` and `pages` in `app.tsx`, and its title in `messages.ts`.

## Decisions

**`DataSource` is the only contract with data.** The grid does not know whether rows come from memory or a server.

**The server and the browser give the same answer.** The in-memory engine in `core` (`queryRows`, `queryGroups`) is the reference, and `packages/server` translates the same questions into PostgreSQL. A test sends 1,500 random filters to both and compares rows and totals. A new meaning for a filter is added in both places.

**A remote source is asked only for what shows.** `useRemoteRows` fetches groups and rows in blocks of 100 and keeps a placeholder for what has not arrived. After a change, the old rows stay until the new ones are here.

**Grid state is plain data behind one reducer.** It can be stored, restored and tested without a browser.

**Every input has the same shape (`ControlProps`).** That is why any of them works in a `Field` and in a grid cell.

**Menus and dialogs use the browser's top layer**, through `popover` and `<dialog>`: no `z-index`, no portals, no clipping.

**Row heights live in one array** (`core/src/data/offsets.ts`), which keeps virtual scrolling fast with details of any height. Open details and the row being edited stay mounted while scrolling, so nothing typed is lost.

**The pivot grid works in three steps.** `engine.ts` reads the records once, `axis.ts` lays out the headings, and `table.ts` joins them for display, export and charts. Collapsing a row computes nothing again.

**The current record is kept by identity, not position.** Sorting does not move the focus to another record.

**Styles live in `@layer`.** Ordinary CSS in the application wins without `!important`.

**Whole days are `YYYY-MM-DD` text.** They do not shift with the time zone and pass through JSON unchanged.

**Chart colors have a fixed order**, checked for color blindness in both themes.

**Report pages have fixed heights in millimeters**, so the preview matches the paper.

## Tests

The logic of `core` is tested without a DOM, the server against a real PostgreSQL engine (PGlite), and components with Testing Library from a person's point of view. jsdom has no layout, so dragging and measuring are checked in a real browser.

`tooling/check-docs.mjs` type-checks every example in these pages.
