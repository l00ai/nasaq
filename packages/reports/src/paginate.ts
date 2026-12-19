import {
  type GroupNode,
  groupRows,
  type SortDescriptor,
  type SummaryDescriptor,
  type SummaryValues,
  summarize,
} from '@nasaq/core';

/** Everything on a page is one of these, each with a fixed height, so pages are exact. */
export type ReportBlock<T> =
  | { kind: 'group'; node: GroupNode<T> }
  | { kind: 'row'; row: T; index: number }
  | { kind: 'groupTotal'; node: GroupNode<T> }
  | { kind: 'grandTotal'; summary: SummaryValues; count: number };

/** Millimeters. */
export const HEIGHTS = {
  title: 30,
  tableHead: 8,
  footer: 8,
  group: 8,
  row: 6.5,
  groupTotal: 7.5,
  grandTotal: 9,
};

export interface PaginateOptions {
  /** Usable page height, inside the margins. */
  height: number;
  groupBy: readonly string[];
  sort?: readonly SortDescriptor[];
  summary: readonly SummaryDescriptor[];
}

export function buildBlocks<T>(rows: readonly T[], options: PaginateOptions): ReportBlock<T>[] {
  const { groupBy, sort = [], summary } = options;
  const blocks: ReportBlock<T>[] = [];
  let index = 0;
  const addRows = (list: readonly T[]) => {
    for (const row of list) blocks.push({ kind: 'row', row, index: index++ });
  };
  const visit = (nodes: GroupNode<T>[]) => {
    for (const node of nodes) {
      blocks.push({ kind: 'group', node });
      if (node.groups) visit(node.groups);
      else addRows(node.rows);
      if (summary.length > 0) blocks.push({ kind: 'groupTotal', node });
    }
  };
  if (groupBy.length > 0) {
    visit(
      groupRows(rows, {
        groups: groupBy.map((field) => ({ field, dir: 'asc' as const })),
        sort,
        summary,
      }),
    );
  } else addRows(rows);
  if (summary.length > 0 && rows.length > 0) {
    blocks.push({ kind: 'grandTotal', summary: summarize(rows, summary), count: rows.length });
  }
  return blocks;
}

export function paginate<T>(rows: readonly T[], options: PaginateOptions): ReportBlock<T>[][] {
  const blocks = buildBlocks(rows, options);
  const pages: ReportBlock<T>[][] = [[]];
  const available = options.height - HEIGHTS.tableHead - HEIGHTS.footer;
  let left = available - HEIGHTS.title;
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i] as ReportBlock<T>;
    let needed = HEIGHTS[block.kind];
    // A group heading never ends a page: it moves with what it introduces.
    if (block.kind === 'group') {
      for (let next = i + 1; next < blocks.length; next++) {
        const follower = blocks[next] as ReportBlock<T>;
        needed += HEIGHTS[follower.kind];
        if (follower.kind !== 'group') break;
      }
    }
    if (needed > left + 1e-6 && (pages.at(-1)?.length ?? 0) > 0) {
      pages.push([]);
      left = available;
    }
    pages.at(-1)?.push(block);
    left -= HEIGHTS[block.kind];
  }
  return pages;
}
