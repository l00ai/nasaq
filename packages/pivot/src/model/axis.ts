import type { PivotNode } from './engine';

/** `total` repeats an expanded node after its children; `grand` is the root. */
export type LineKind = 'value' | 'total' | 'grand';

/** One row, or one column, of cells. */
export interface AxisLine {
  node: PivotNode;
  kind: LineKind;
}

/** A value's header, which may cover several lines and several levels. */
export interface AxisHeader extends AxisLine {
  key: string;
  level: number;
  levelSpan: number;
  from: number;
  /** Exclusive. */
  to: number;
  /** Null when there is nothing below it. */
  expanded: boolean | null;
}

export interface AxisOptions {
  /** Number of fields on this axis. */
  depth: number;
  collapsed: ReadonlySet<string>;
  totals: boolean;
  grandTotal: boolean;
}

export interface AxisLayout {
  lines: AxisLine[];
  headers: AxisHeader[];
}

/** Lays out an axis. Rows and columns are the same problem, turned by ninety degrees. */
export function layoutAxis(root: PivotNode, options: AxisOptions): AxisLayout {
  const { depth, collapsed, totals, grandTotal } = options;
  const lines: AxisLine[] = [];
  const headers: AxisHeader[] = [];

  function addLine(node: PivotNode, kind: LineKind, expanded: boolean | null) {
    const level = Math.max(0, node.level);
    headers.push({
      key: `${kind}:${node.id}`,
      node,
      kind,
      level,
      levelSpan: Math.max(1, depth - level),
      from: lines.length,
      to: lines.length + 1,
      expanded,
    });
    lines.push({ node, kind });
  }

  function visit(node: PivotNode) {
    const hasChildren = node.children.length > 0;
    if (!hasChildren || collapsed.has(node.id)) {
      addLine(node, 'value', hasChildren ? false : null);
      return;
    }
    const header: AxisHeader = {
      key: `value:${node.id}`,
      node,
      kind: 'value',
      level: node.level,
      levelSpan: 1,
      from: lines.length,
      to: 0,
      expanded: true,
    };
    headers.push(header);
    node.children.forEach(visit);
    header.to = lines.length;
    // The total of a single value would only repeat it.
    if (totals && node.children.length > 1) addLine(node, 'total', null);
  }

  root.children.forEach(visit);
  if (lines.length === 0 || (grandTotal && lines.length > 1)) addLine(root, 'grand', null);
  return { lines, headers };
}

/** Ids of every node that has children, for "collapse all". */
export function expandableIds(root: PivotNode, level?: number): string[] {
  const ids: string[] = [];
  const visit = (node: PivotNode) => {
    if (node.children.length === 0) return;
    if (node.level >= 0 && (level === undefined || node.level === level)) ids.push(node.id);
    node.children.forEach(visit);
  };
  visit(root);
  return ids;
}
