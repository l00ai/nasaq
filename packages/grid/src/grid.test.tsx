import {
  createArraySource,
  createDetailSource,
  createMemoryServer,
  createRemoteSource,
  type DataRequest,
  type DataSource,
} from '@nasaq/core';
import { NasaqProvider, type OptionSource, type OptionValue, required } from '@nasaq/ui';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DataGrid,
  type DataGridHandle,
  type DataGridProps,
  type DetailOptions,
  type GridColumn,
} from '.';
import { layoutColumns, orderColumns, resolveColumns } from './model/columns';
import { draftChanges } from './model/edit';
import { splitFilter } from './model/query';
import { rowOrder } from './model/row-order';
import { buildRows } from './model/rows';

interface Item {
  id: number;
  name: string;
  city: string;
  total: number | null;
  active: boolean;
}

const items: Item[] = [
  { id: 1, name: 'Sara', city: 'Amman', total: 30, active: true },
  { id: 2, name: 'Omar', city: 'Irbid', total: 10, active: false },
  { id: 3, name: 'Lina', city: 'Amman', total: 20, active: true },
];

const columns: GridColumn<Item>[] = [
  { field: 'name', title: 'Name', rules: [required()] },
  { field: 'city', title: 'City' },
  { field: 'total', title: 'Total', type: 'number', summary: 'sum' },
  { field: 'active', title: 'Active', type: 'boolean' },
];

function setup(props: Partial<DataGridProps<Item>> = {}) {
  const source = createArraySource(items, {
    key: 'id',
    createRow: (values) => ({ city: '', total: null, active: false, name: '', ...values, id: 99 }),
  });
  const handle = createRef<DataGridHandle<Item>>();
  const user = userEvent.setup();
  render(
    <NasaqProvider defaults={{ locale: 'en', theme: 'light' }}>
      <DataGrid<Item> ref={handle} label="Items" source={source} columns={columns} {...props} />
    </NasaqProvider>,
  );
  return { source, user, handle };
}

const dataRows = () => [...document.querySelectorAll('.nq-grid__row--data')];
const names = () => dataRows().map((row) => row.querySelectorAll('[data-nav]')[1]?.textContent);
const cell = (nav: string) => document.querySelector(`[data-nav="${nav}"]`) as HTMLElement;

beforeEach(() => localStorage.clear());

describe('data shaping', () => {
  it('totals only what is shown', async () => {
    const hidden = columns.map((column) =>
      column.field === 'total' ? { ...column, hidden: true } : column,
    );
    setup({ columns: hidden, defaultGroups: [{ field: 'city', dir: 'asc' }] });
    await screen.findByText(/Amman/);
    expect(document.body.textContent).not.toContain('Sum=');
  });

  it('sorts from the header and shows the total', async () => {
    const { user } = setup();
    await waitFor(() => expect(names()).toEqual(['Sara', 'Omar', 'Lina']));
    await user.click(screen.getByText('Name'));
    await waitFor(() => expect(names()).toEqual(['Lina', 'Omar', 'Sara']));
    await user.click(screen.getByText('Name'));
    await waitFor(() => expect(names()).toEqual(['Sara', 'Omar', 'Lina']));
    expect(screen.getByText('Sum=60')).toBeTruthy();
  });

  it('searches, then reports the filter row in words', async () => {
    const { user } = setup({ filterRow: true });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.type(screen.getByLabelText('Filter City'), 'amm');
    await waitFor(() => expect(names()).toEqual(['Sara', 'Lina']));
    expect(screen.getByText('Contains amm')).toBeTruthy();
    await user.click(screen.getByLabelText('Enable filter'));
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.click(screen.getByLabelText('Clear filter'));
    await user.type(screen.getByLabelText('Enter text to search…'), 'omar');
    await waitFor(() => expect(names()).toEqual(['Omar']));
  });

  it('filters by picking values in the header', async () => {
    const { user } = setup();
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.click(screen.getByLabelText('Filter values of City'));
    await user.click(await screen.findByLabelText(/Irbid/));
    await waitFor(() => expect(names()).toEqual(['Omar']));
    expect(screen.getByText('Equals Irbid')).toBeTruthy();
  });

  it('names every value of a longer list in the filter panel', async () => {
    setup({ defaultFilters: { name: { op: 'in', value: ['Sara', 'Omar'] } } });
    expect(await screen.findByText(/^Is any of Sara. Omar$/)).toBeTruthy();
  });

  it('groups with counts and collapses', async () => {
    const { user, handle } = setup({ defaultGroups: [{ field: 'city', dir: 'asc' }] });
    const group = await screen.findByText(/City: Amman \(Count=2\)/);
    expect(dataRows()).toHaveLength(3);
    await user.dblClick(group);
    expect(dataRows()).toHaveLength(1);
    act(() => handle.current?.collapseAll());
    expect(dataRows()).toHaveLength(0);
  });

  it('pages and steps back when the last page disappears', async () => {
    const { user, source } = setup({ pageSize: 2 });
    await waitFor(() => expect(dataRows()).toHaveLength(2));
    await user.click(screen.getByLabelText('Next page'));
    await waitFor(() => expect(names()).toEqual(['Lina']));
    await act(async () => source.remove?.(3));
    await waitFor(() => expect(names()).toEqual(['Sara', 'Omar']));
  });
});

describe('editing', () => {
  it('edits a cell and saves when the row is left', async () => {
    const { user, source } = setup({ editing: true });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.click(screen.getByText('Omar'));
    const input = screen.getByLabelText<HTMLInputElement>('Name');
    expect(document.activeElement).toBe(input);
    await user.clear(input);
    await user.type(input, 'Omar K');
    await user.click(screen.getByText('Lina'));
    await waitFor(async () => expect((await source.load()).data[1]?.name).toBe('Omar K'));
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Lina');
  });

  it('keeps an invalid row open and cancels with Escape', async () => {
    const { user, source } = setup({ editing: true });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.click(screen.getByText('Omar'));
    await user.clear(screen.getByLabelText('Name'));
    await user.click(screen.getByText('Lina'));
    expect((await screen.findByRole('alert')).textContent).toContain('required');
    await user.click(screen.getByLabelText(/^Name/));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(names()).toEqual(['Sara', 'Omar', 'Lina']));
    expect((await source.load()).data[1]?.name).toBe('Omar');
  });

  it('toggles a check box with one click and adds through the new item row', async () => {
    const { user, source } = setup({ editing: true });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.click(cell('1:4'));
    await waitFor(async () => expect((await source.load()).data[1]?.active).toBe(true));
    await user.click(screen.getByText('Click here to add a new row'));
    await user.type(screen.getByLabelText('Name'), 'Huda{Enter}');
    await waitFor(() => expect(names()).toContain('Huda'));
  });

  it('shows a server error and keeps the row open', async () => {
    const source = createArraySource(items, { key: 'id' });
    const failing: DataSource<Item> = {
      ...source,
      update: () => Promise.reject(new Error('Name is taken')),
    };
    const { user } = setup({ source: failing, editing: true });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.click(screen.getByText('Omar'));
    await user.type(screen.getByLabelText('Name'), 'X{Enter}');
    expect((await screen.findByRole('alert')).textContent).toContain('Name is taken');
  });

  it('deletes after confirmation', async () => {
    const { user } = setup({ editing: true });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    fireEvent.contextMenu(screen.getByText('Omar'), { clientX: 5, clientY: 5 });
    await user.click(screen.getByRole('menuitem', { name: /Delete/ }));
    await user.click(within(screen.getByRole('alertdialog')).getByText('Delete'));
    await waitFor(() => expect(names()).toEqual(['Sara', 'Lina']));
  });
});

describe('keyboard and selection', () => {
  it('moves between cells, mirrored in RTL, and edits by typing', async () => {
    const { user, source } = setup({ editing: true });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    act(() => cell('0:1').focus());
    await user.keyboard('{ArrowDown}{ArrowRight}');
    expect(document.activeElement).toBe(cell('1:2'));
    expect(screen.getByText('Record 2 of 3')).toBeTruthy();
    await user.keyboard('Aqaba{Enter}');
    await waitFor(async () => expect((await source.load()).data[1]?.city).toBe('Aqaba'));
    await waitFor(() => expect(document.activeElement).toBe(cell('1:2')));
  });

  it('selects a range with Shift', async () => {
    const onSelectionChange = vi.fn();
    const { user } = setup({ selectable: true, onSelectionChange });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    const boxes = screen.getAllByLabelText('Select row');
    await user.click(boxes[0] as HTMLElement);
    await user.keyboard('{Shift>}');
    await user.click(boxes[2] as HTMLElement);
    await user.keyboard('{/Shift}');
    expect(onSelectionChange).toHaveBeenLastCalledWith([1, 2, 3]);
  });
});

interface Line {
  id: number;
  itemId: number;
  product: string;
}

describe('master-detail', () => {
  function setupDetail(
    props: Partial<DataGridProps<Item>> = {},
    options: Partial<DetailOptions<Item>> = {},
  ) {
    const lines = createArraySource<Line>(
      [
        { id: 1, itemId: 1, product: 'Pen' },
        { id: 2, itemId: 1, product: 'Ink' },
        { id: 3, itemId: 2, product: 'Desk' },
      ],
      { key: 'id', createRow: (values) => ({ itemId: 0, product: '', ...values, id: 50 }) },
    );
    const views = [
      {
        id: 'lines',
        title: 'Lines',
        render: (item: Item) => (
          <DataGrid<Line>
            label={`Lines of ${item.name}`}
            source={createDetailSource(
              lines,
              { field: 'itemId', op: 'eq', value: item.id },
              { itemId: item.id },
            )}
            columns={[{ field: 'product', title: 'Product' }]}
            groupPanel={false}
            findPanel={false}
            navigator={false}
            editing
          />
        ),
      },
    ];
    return { lines, views, ...setup({ ...props, detail: { views, ...options } }) };
  }
  const expand = (index: number) => screen.getAllByLabelText('Show details')[index] as HTMLElement;

  it('shows only the rows of the expanded master, and hides them again', async () => {
    const { user } = setupDetail();
    await waitFor(() => expect(screen.getAllByLabelText('Show details')).toHaveLength(3));
    await user.click(expand(0));
    const detail = within(await screen.findByLabelText('Lines of Sara'));
    expect(await detail.findByText('Pen')).toBeTruthy();
    expect(detail.getByText('Ink')).toBeTruthy();
    expect(detail.queryByText('Desk')).toBeNull();
    await user.click(screen.getByLabelText('Hide details'));
    expect(screen.queryByLabelText('Lines of Sara')).toBeNull();
  });

  it('keeps the keyboard of master and detail apart', async () => {
    const { user } = setupDetail();
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    act(() => (screen.getByText('Sara').closest('[data-nav]') as HTMLElement).focus());
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    const detail = within(await screen.findByLabelText('Lines of Sara'));
    await detail.findByText('Pen');
    // From the master, the arrow passes over the open detail to the next record.
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement?.textContent).toBe('Omar');
    expect(screen.getByText('Record 2 of 3')).toBeTruthy();
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement?.textContent).toBe('Sara');
    // Inside the detail, arrows move the detail and leave the master's record alone.
    act(() => (detail.getByText('Pen').closest('[data-nav]') as HTMLElement).focus());
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement?.textContent).toBe('Ink');
    expect(screen.getByText('Record 1 of 3')).toBeTruthy();
  });

  it('adds a detail row under its master', async () => {
    const { user, lines } = setupDetail();
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.click(expand(1));
    const detail = within(await screen.findByLabelText('Lines of Omar'));
    await user.click(detail.getByText('Click here to add a new row'));
    await user.type(detail.getByLabelText('Product'), 'Lamp{Enter}');
    expect(await detail.findByText('Lamp')).toBeTruthy();
    expect((await lines.load()).data.at(-1)).toEqual({ id: 50, itemId: 2, product: 'Lamp' });
  });

  it('can keep one detail open and refuse rows that have none', async () => {
    const { user } = setupDetail({}, { single: true, isExpandable: (item) => item.id !== 3 });
    await waitFor(() => expect(screen.getAllByLabelText('Show details')).toHaveLength(2));
    await user.click(expand(0));
    await screen.findByLabelText('Lines of Sara');
    await user.click(expand(0));
    await screen.findByLabelText('Lines of Omar');
    expect(screen.queryByLabelText('Lines of Sara')).toBeNull();
  });

  it('follows the record, not its position, when rows above it change', async () => {
    const onFocusedRowChange = vi.fn();
    const { user } = setupDetail({ onFocusedRowChange });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.click(screen.getByText('Lina'));
    expect(screen.getByText('Record 3 of 3')).toBeTruthy();
    await user.click(expand(0));
    await screen.findByLabelText('Lines of Sara');
    act(() => (screen.getByText('Lina').closest('[data-nav]') as HTMLElement).focus());
    await user.click(screen.getByText('Name'));
    await waitFor(() => expect(screen.getByText('Record 1 of 3')).toBeTruthy());
    expect(onFocusedRowChange).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Lina' }));
  });
});

describe('sources with limits', () => {
  const people: OptionSource<OptionValue> = {
    search: async (text) =>
      [
        { value: 'Amman', label: 'Capital' },
        { value: 'Irbid', label: 'North' },
      ].filter((option) => option.label.toLowerCase().includes(text.toLowerCase())),
    find: async (values) => (values.includes('Irbid') ? [{ value: 'Irbid', label: 'North' }] : []),
  };
  const limited: GridColumn<Item>[] = [
    { field: 'name', title: 'Name', filterOperators: ['contains'] },
    { field: 'city', title: 'City', filterOperators: ['eq'], filterOptions: people },
  ];

  it('offers only what the server can answer', async () => {
    const source: DataSource<Item> = {
      ...createArraySource(items, { key: 'id' }),
      capabilities: { compoundFilter: false, multiSort: false },
    };
    const { user } = setup({ source, columns: limited, filterRow: true });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    expect(screen.queryByLabelText(/^Comparison for/)).toBeNull();
    await user.click(screen.getByLabelText('Filter values of Name'));
    expect(screen.queryByRole('tab')).toBeNull();
    await user.keyboard('{Escape}');
    fireEvent.contextMenu(screen.getByText('Name'), { clientX: 5, clientY: 5 });
    expect(screen.queryByText('Filter editor…')).toBeNull();
    await user.keyboard('{Escape}');
    await user.click(screen.getByText('Name'));
    await user.keyboard('{Shift>}');
    await user.click(screen.getByText('City'));
    await user.keyboard('{/Shift}');
    expect(document.querySelectorAll('[aria-sort]')).toHaveLength(1);
  });

  it('filters by a choice searched on the server, and names it', async () => {
    const { user } = setup({ columns: limited, filterRow: true });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.type(screen.getByLabelText('Filter City'), 'nor');
    await user.click(await screen.findByRole('option', { name: 'North' }));
    await waitFor(() => expect(names()).toEqual(['Omar']));
    expect(await screen.findByText('Equals North')).toBeTruthy();
  });
});

describe('inside an application', () => {
  it('starts from a given state, reports changes and opens a row with one click', async () => {
    const onStateChange = vi.fn();
    const onRowClick = vi.fn();
    const { user } = setup({
      pageSize: 1,
      onStateChange,
      onRowClick,
      initialState: { page: 1, sort: [{ field: 'name', dir: 'asc' }] },
    });
    await waitFor(() => expect(names()).toEqual(['Omar']));
    await user.click(screen.getByText('Omar'));
    expect(onRowClick).toHaveBeenCalledWith(items[1]);
    await user.click(screen.getByLabelText('Next page'));
    await waitFor(() => expect(names()).toEqual(['Sara']));
    expect(onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('prefers the given state over the remembered one', async () => {
    localStorage.setItem(
      'grid',
      JSON.stringify({ filters: { city: { op: 'eq', value: 'Irbid' } }, hidden: ['total'] }),
    );
    setup({ storageKey: 'grid', initialState: { filters: {} } });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    expect(screen.queryByText('Total')).toBeNull();
  });
});

describe('large data', () => {
  it('renders only the visible rows', async () => {
    const many = Array.from({ length: 20_000 }, (_, id) => ({ ...(items[0] as Item), id }));
    setup({ source: createArraySource(many, { key: 'id' }) });
    await waitFor(() => expect(dataRows().length).toBeGreaterThan(5));
    expect(dataRows().length).toBeLessThan(60);
  });
});

describe('model', () => {
  it('pins to both sides and gives spare width to flexible columns', () => {
    const layout = layoutColumns(
      resolveColumns<Item>([
        { field: 'name', title: '', width: 100, pinned: 'end' },
        { field: 'city', title: '' },
        { field: 'total', title: '', width: 100, pinned: 'start' },
      ]),
      { order: [], hidden: [], widths: {}, pinned: {}, groups: [] },
      { viewport: 1000, selectable: false, expandable: false, autoWidth: true },
    );
    expect(layout.map((item) => item.id)).toEqual(['$indicator', 'total', 'city', 'name']);
    expect(layout.reduce((sum, item) => sum + item.width, 0)).toBe(1000);
    expect(layout[1]?.pin).toMatchObject({ side: 'start', offset: 24 });
  });

  it('keeps a saved order when columns are added or removed', () => {
    const order = orderColumns([{ id: 'a' }, { id: 'new' }, { id: 'b' }], ['b', 'gone', 'a']);
    expect(order.map((item) => item.id)).toEqual(['b', 'new', 'a']);
  });

  it('sends only changes and folds nested fields', () => {
    const row = { id: 1, name: 'a', customer: { id: 5, name: 'x' } };
    expect(draftChanges(row, { name: 'a', 'customer.name': 'y' })).toEqual({
      customer: { id: 5, name: 'y' },
    });
  });

  it('keeps simple filters in the filter row and richer ones whole', () => {
    const resolved = resolveColumns(columns);
    const simple = { field: 'city', op: 'eq', value: 'x' } as const;
    expect(splitFilter(simple, resolved).filters).toEqual({ city: { op: 'eq', value: 'x' } });
    const rich = { logic: 'or' as const, filters: [simple, { ...simple, value: 'y' }] };
    expect(splitFilter(rich, resolved)).toEqual({ filters: {}, criteria: rich });
  });
});

it('says what deleting a row means here before doing it', async () => {
  const { source, user } = setup({
    editing: { deleteMessage: (row) => `${row.name} moves to the archive` },
  });
  await waitFor(() => expect(dataRows()).toHaveLength(3));
  fireEvent.contextMenu(screen.getByText('Omar'));
  await user.click(await screen.findByText('Delete'));
  expect(await screen.findByText('Omar moves to the archive')).toBeTruthy();
  expect((await source.load()).totalCount).toBe(3);
});

describe('moving rows', () => {
  interface Folder {
    id: number;
    name: string;
    parent: number | null;
  }
  // 1 ─ 11 ─ 111, 12 and 2 ─ 21 and 3, each 28 pixels high.
  const folders: Folder[] = [
    { id: 1, name: 'One', parent: null },
    { id: 11, name: 'One A', parent: 1 },
    { id: 111, name: 'One A i', parent: 11 },
    { id: 12, name: 'One B', parent: 1 },
    { id: 2, name: 'Two', parent: null },
    { id: 21, name: 'Two A', parent: 2 },
    { id: 3, name: 'Three', parent: null },
  ];
  const parentOf = (folder: Folder) => folder.parent;
  const folderColumns: GridColumn<Folder>[] = [{ field: 'name', title: 'Name' }];

  function setupFolders(props: Partial<DataGridProps<Folder>> = {}) {
    const onMove = vi.fn();
    const user = userEvent.setup();
    render(
      <NasaqProvider defaults={{ locale: 'en', theme: 'light' }}>
        <DataGrid<Folder>
          label="Folders"
          source={createArraySource(folders, { key: 'id' })}
          columns={folderColumns}
          reordering={{ onMove, parentOf }}
          {...props}
        />
      </NasaqProvider>,
    );
    return { onMove, user };
  }

  /** jsdom has no layout: the first row starts at the top of the window. */
  function drag(name: string, y: number) {
    const scroller = document.querySelector('.nq-grid__scroller') as HTMLElement;
    scroller.getBoundingClientRect = () => ({ top: -500, bottom: 1000 }) as DOMRect;
    document.elementFromPoint = () => scroller;
    const row = dataRows().find((item) => item.textContent === name) as HTMLElement;
    const grip = row.querySelector('.nq-grid__grip') as HTMLElement;
    fireEvent.pointerDown(grip, { button: 0, pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 20, clientY: y });
  }
  const drop = () => fireEvent.pointerUp(window, { pointerId: 1 });
  const mark = () => document.querySelector<HTMLElement>('.nq-grid__drop-mark')?.style.top;

  it('drops a row and its branch beside the sibling whose branch it is over', async () => {
    const { onMove } = setupFolders();
    await screen.findByText('Three');
    // Over the lower half of the branch of Two, through its child.
    drag('One', 28 * 5 + 20);
    expect(mark()).toBe(`${28 * 6}px`);
    const faded = dataRows().filter((row) => row.classList.contains('is-moving'));
    expect(faded.map((row) => row.textContent)).toEqual(['One', 'One A', 'One A i', 'One B']);
    drop();
    expect(onMove).toHaveBeenCalledWith(folders[0], folders[4], 'after');
    await waitFor(() => expect(document.querySelector('.is-moving')).toBeNull());
    expect(mark()).toBeUndefined();
  });

  it('keeps a row among the children of its parent, and does nothing where it already is', async () => {
    const { onMove } = setupFolders();
    await screen.findByText('Three');
    // Over another root, the end of the branch before it, and itself.
    for (const y of [28 * 4 + 5, 28 * 2 + 20, 28 * 3 + 5]) {
      drag('One B', y);
      expect(mark()).toBeUndefined();
      drop();
    }
    expect(onMove).not.toHaveBeenCalled();
    drag('One B', 28 + 5);
    drop();
    expect(onMove).toHaveBeenCalledWith(folders[3], folders[1], 'before');
  });

  it('moves from the row menu too, one sibling at a time', async () => {
    const { onMove, user } = setupFolders();
    fireEvent.contextMenu(await screen.findByText('Two'));
    await user.click(await screen.findByRole('menuitem', { name: 'Move up' }));
    expect(onMove).toHaveBeenCalledWith(folders[4], folders[0], 'before');
    fireEvent.contextMenu(screen.getByText('Two A'));
    const down = await screen.findByRole<HTMLButtonElement>('menuitem', { name: 'Move down' });
    expect(down.disabled).toBe(true);
  });

  it('is offered only in the own order of the rows, and for rows that may move', async () => {
    const { user } = setupFolders({
      reordering: { onMove: vi.fn(), parentOf, allowMove: (folder) => folder.id !== 2 },
    });
    await screen.findByText('Three');
    expect(document.querySelectorAll('.nq-grid__grip')).toHaveLength(6);
    await user.click(screen.getByText('Name'));
    await waitFor(() => expect(document.querySelector('.nq-grid__grip')).toBeNull());
  });

  it('says why a row could not be moved', async () => {
    setupFolders({
      reordering: { onMove: () => Promise.reject(new Error('Changed elsewhere')), parentOf },
    });
    await screen.findByText('Three');
    drag('Three', 2);
    drop();
    expect(await screen.findByText('Changed elsewhere')).toBeTruthy();
    expect(document.querySelector('.is-moving')).toBeNull();
  });

  it('never mixes the children of parents that filtering left out', () => {
    const shown = [folders[1], folders[3], folders[5], folders[6]] as Folder[];
    const rows = buildRows(shown, {
      source: { keyOf: (folder: Folder) => folder.id },
      groups: [],
      sort: [],
      summary: [],
      expansion: { byDefault: true, flipped: new Set() },
      openDetails: new Set(),
    });
    const { neighbour, branchEnd } = rowOrder(rows, parentOf);
    expect([neighbour(0, 1), neighbour(1, 1), neighbour(2, 1)]).toEqual([1, -1, -1]);
    expect([neighbour(1, -1), neighbour(3, -1)]).toEqual([0, -1]);
    expect(branchEnd(1)).toBe(2);
  });

  it('gives a row the color it is told', async () => {
    setupFolders({ rowColor: (folder) => (folder.id === 2 ? 'green' : undefined) });
    const row = (await screen.findByText('Two')).closest<HTMLElement>('.nq-grid__row--data');
    expect(row?.style.getPropertyValue('--nq-row-color')).toBe('green');
    expect(document.querySelectorAll('.has-color')).toHaveLength(1);
  });
});

describe('beside a form', () => {
  const editable = columns.map((column) =>
    column.field === 'total' ? { ...column, editable: (row: Item) => row.active } : column,
  );

  it('keeps the click for the row and edits on a double click, cell by cell', async () => {
    const onRowClick = vi.fn();
    const { source, user } = setup({
      columns: editable,
      editing: { startOn: 'doubleClick', newItemRow: false },
      onRowClick,
      findProps: { 'data-scan': 'fill' },
    });
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    expect(document.querySelector('input[data-scan=fill]')).toBeTruthy();
    await user.click(screen.getByText('Omar'));
    expect(onRowClick.mock.lastCall?.[0]).toMatchObject({ id: 2 });
    expect(document.querySelector('.nq-grid__row--edit')).toBeNull();
    // A single click on a check box must not change the record either.
    await user.click(cell('0:4'));
    expect((await source.load()).data[0]?.active).toBe(true);

    await user.dblClick(screen.getByText('Omar'));
    const input = document.querySelector('[data-editing] input') as HTMLInputElement;
    expect(input.value).toBe('Omar');
    await user.clear(input);
    await user.type(input, 'Omran{Enter}');
    await waitFor(() => expect(names()).toContain('Omran'));

    // Omar is not active, so the total of that row stays closed.
    await user.dblClick(cell('1:3'));
    expect(document.querySelector('.nq-grid__row--edit')).toBeNull();
    await user.dblClick(cell('0:3'));
    expect(document.querySelector('[data-editing] input')).toBeTruthy();
  });

  it('follows a row chosen outside, and reports the rows it has', async () => {
    const onRowsChange = vi.fn();
    const onFocusedRowChange = vi.fn();
    const source = createArraySource(items, { key: 'id' });
    const ui = (focusedKey: number | null) => (
      <NasaqProvider defaults={{ locale: 'en', theme: 'light' }}>
        <DataGrid<Item>
          label="Items"
          source={source}
          columns={columns}
          focusedKey={focusedKey}
          onRowsChange={onRowsChange}
          onFocusedRowChange={onFocusedRowChange}
        />
      </NasaqProvider>
    );
    const { rerender } = render(ui(3));
    await waitFor(() => expect(onFocusedRowChange.mock.lastCall?.[0]?.id).toBe(3));
    expect(onRowsChange.mock.lastCall?.[0].map((row: Item) => row.id)).toEqual([1, 2, 3]);
    rerender(ui(2));
    await waitFor(() => expect(onFocusedRowChange.mock.lastCall?.[0]?.id).toBe(2));
    // People keep control: the same key does not pull them back.
    act(() => cell('1:1').focus());
    fireEvent.keyDown(cell('1:1'), { key: 'ArrowUp' });
    await waitFor(() => expect(onFocusedRowChange.mock.lastCall?.[0]?.id).toBe(1));
    rerender(ui(2));
    expect(onFocusedRowChange.mock.lastCall?.[0]?.id).toBe(1);
  });
});

describe('rows that stay on the server', () => {
  const many: Item[] = Array.from({ length: 5000 }, (_, index) => ({
    id: index + 1,
    name: `Person ${index + 1}`,
    city: index < 250 ? `Village ${index}` : index % 2 ? 'Amman' : 'Irbid',
    total: index % 10,
    active: index % 3 === 0,
  }));

  function setupRemote(props: Partial<DataGridProps<Item>> = {}) {
    let rows = many;
    let failure: Error | null = null;
    const requests: DataRequest[] = [];
    const source = createRemoteSource<Item>({
      key: 'id',
      send: async (request) => {
        requests.push(request);
        if (failure && request.op !== 'describe') throw failure;
        return createMemoryServer(rows, {
          id: 'number',
          name: 'string',
          city: 'string',
          total: 'number',
          active: 'boolean',
        })(request);
      },
      update: async (key, changes) => {
        rows = rows.map((row) => (row.id === key ? { ...row, ...changes } : row));
        return rows.find((row) => row.id === key) as Item;
      },
    });
    const handle = createRef<DataGridHandle<Item>>();
    const user = userEvent.setup();
    render(
      <NasaqProvider defaults={{ locale: 'en', theme: 'light' }}>
        <DataGrid<Item> ref={handle} label="Items" source={source} columns={columns} {...props} />
      </NasaqProvider>,
    );
    return {
      source,
      user,
      handle,
      requests,
      fail: (error: Error | null) => {
        failure = error;
      },
    };
  }
  const scrollTo = (top: number) => {
    const scroller = document.querySelector('.nq-grid__scroller') as HTMLElement;
    scroller.scrollTop = top;
    fireEvent.scroll(scroller);
  };
  const groupTitles = () =>
    [...document.querySelectorAll('.nq-grid__row--group')].map((row) => row.textContent);

  it('fetches only what is in view, and totals everything', async () => {
    const { requests } = setupRemote();
    await waitFor(() => expect(names()[0]).toBe('Person 1'));
    expect(await screen.findByText('Sum=22,500')).toBeTruthy();
    scrollTo(28 * 3000);
    await waitFor(() => expect(names()).toContain('Person 3005'));
    const blocks = requests.filter((request) => request.op === 'load' && request.take);
    expect(blocks.length).toBeLessThanOrEqual(3);
  });

  it('lists every group however many there are, and opens one to its own rows', async () => {
    const { user } = setupRemote({ initialState: { groups: [{ field: 'city', dir: 'asc' }] } });
    await waitFor(() => expect(groupTitles()[0]).toContain('Amman'));
    expect(groupTitles()[0]).toContain('2,375');
    // Amman, Irbid and 250 villages: more than one block of groups.
    expect(document.querySelector('[role=treegrid]')?.getAttribute('aria-rowcount')).toBe('253');
    scrollTo(28 * 252);
    await waitFor(() => expect(groupTitles().at(-1)).toContain('Village 249'));
    scrollTo(0);
    await waitFor(() => expect(groupTitles()[0]).toContain('Amman'));
    await user.click(document.querySelector('.nq-grid__row--group [data-toggle]') as Element);
    await waitFor(() => expect(dataRows()[0]?.textContent).toContain('Person 252'));
  });

  it('offers values from the server, counted under the other filters', async () => {
    const { user, requests } = setupRemote({
      initialState: { filters: { total: { op: 'eq', value: 3 } } },
    });
    await waitFor(() => expect(names()[0]).toBe('Person 4'));
    await user.click(screen.getByLabelText('Filter values of City'));
    await user.click(await screen.findByLabelText(/Amman/));
    await waitFor(() => expect(names()[0]).toBe('Person 254'));
    expect(requests.some((request) => request.op === 'groups')).toBe(true);
  });

  it('selects and returns every matching row, not just the ones fetched', async () => {
    const onSelectionChange = vi.fn();
    const { user, handle } = setupRemote({
      selectable: true,
      onSelectionChange,
      initialState: { filters: { active: { op: 'eq', value: true } } },
    });
    await waitFor(() => expect(dataRows().length).toBeGreaterThan(0));
    expect(await handle.current?.loadAllRows()).toHaveLength(1667);
    await user.click(screen.getByLabelText('Select all rows shown'));
    await waitFor(() => expect(onSelectionChange).toHaveBeenCalled());
    expect(onSelectionChange.mock.lastCall?.[0]).toHaveLength(1667);
  });

  it('shows a change without losing the list, and recovers from a failure', async () => {
    const { source, user, fail } = setupRemote();
    await waitFor(() => expect(names()[0]).toBe('Person 1'));
    await act(async () => {
      await source.update?.(1, { name: 'Renamed' });
      expect(dataRows().length).toBeGreaterThan(0);
    });
    await waitFor(() => expect(names()[0]).toBe('Renamed'));
    fail(new Error('offline'));
    await user.click(screen.getByText('Name'));
    expect(await screen.findByText(/offline/)).toBeTruthy();
    fail(null);
    await user.click(screen.getByText('Try again'));
    await waitFor(() => expect(names()[0]).toBe('Person 2'));
    expect(screen.queryByText(/offline/)).toBeNull();
  });

  it('lists the choices of a column whose values the server cannot list', async () => {
    const answer = createMemoryServer(many, { id: 'number', name: 'string' });
    const requests: DataRequest[] = [];
    const source = createRemoteSource<Item>({
      key: 'id',
      send: async (request) => {
        requests.push(request);
        if (request.op === 'describe') {
          const fields = (await answer(request)) as Record<string, object>;
          const tags = { type: 'json', sortable: false, groupable: false, searchable: false };
          return { ...fields, tags: { ...tags, operators: ['in'] } };
        }
        return request.filter ? { data: [], totalCount: 0 } : answer(request);
      },
    });
    const options = [
      { value: 'a', label: 'First' },
      { value: 'b', label: 'Second' },
    ];
    const { user } = setup({
      source,
      columns: [
        { field: 'name', title: 'Name' },
        { field: 'tags', title: 'Tags', filterOptions: options },
      ],
    });
    await waitFor(() => expect(dataRows().length).toBeGreaterThan(0));
    await user.click(await screen.findByLabelText('Filter values of Tags'));
    await user.click(await screen.findByLabelText('Second'));
    await waitFor(() => expect(requests.at(-1)).toMatchObject({ op: 'load' }));
    expect(requests.some((request) => request.op === 'groups')).toBe(false);
    expect(JSON.stringify(requests)).toContain('"op":"in","value":["b"]');
  });

  it('does not offer what the server refuses', async () => {
    const source = createRemoteSource<Item>({
      key: 'id',
      send: async (request) => {
        const answer = await createMemoryServer(many, {
          id: 'number',
          name: 'string',
          city: 'string',
          total: 'number',
          active: 'boolean',
        })(request);
        if (request.op !== 'describe') return answer;
        const fields = answer as Record<string, object>;
        return {
          ...fields,
          city: { ...fields.city, operators: [], sortable: false, groupable: false },
        };
      },
    });
    setup({ source });
    await waitFor(() => expect(dataRows().length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.queryByLabelText('Filter values of City')).toBeNull());
    expect(screen.getByLabelText('Filter values of Name')).toBeTruthy();
  });
});
