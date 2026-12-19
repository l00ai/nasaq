import type { ValueType } from '../data/types';

export interface ExportColumn {
  title: string;
  type?: ValueType;
  /** Excel number format, e.g. `#,##0.00`. */
  numberFormat?: string;
  width?: number;
}

/** What every exporter consumes: plain columns and cells. */
export interface ExportTable {
  columns: ExportColumn[];
  rows: unknown[][];
  /** Replaces the single row of column titles with several. */
  headRows?: string[][];
  /** Merged cells, counted from the first head row. */
  merges?: CellRange[];
  /** Columns that stay in view while scrolling sideways. */
  frozenColumns?: number;
}

/** Zero-based and inclusive at both ends. */
export interface CellRange {
  fromRow: number;
  toRow: number;
  fromColumn: number;
  toColumn: number;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Safari needs the URL to outlive the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
