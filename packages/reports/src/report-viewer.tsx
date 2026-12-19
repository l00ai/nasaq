import {
  displayValue,
  downloadBlob,
  excelFormatOf,
  type FormatName,
  getValue,
  type SortDescriptor,
  type SummaryType,
  type SummaryValues,
  summaryKey,
  toXlsxBlob,
  type ValueType,
} from '@nasaq/core';
import { Button, IconButton, useElementSize, useFormat, useMessages, useNasaq } from '@nasaq/ui';
import { type CSSProperties, type ReactNode, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { reportMessages } from './messages';
import { HEIGHTS, paginate, type ReportBlock } from './paginate';

export interface ReportColumn<T> {
  field: (keyof T & string) | (string & {});
  title: string;
  type?: ValueType;
  format?: FormatName;
  /** Share of the page width, relative to the other columns. */
  width?: number;
  align?: 'start' | 'center' | 'end';
  options?: readonly { value: unknown; label: string }[];
  summary?: SummaryType;
}

export interface ReportProps<T> {
  title: string;
  data: readonly T[];
  columns: readonly ReportColumn<T>[];
  /** Each field starts a level of groups with their own totals. */
  groupBy?: readonly string[];
  sort?: readonly SortDescriptor[];
  /** Printed under the title, e.g. the period and the filters used. */
  parameters?: readonly { label: string; value: string }[];
  /** Company name or logo, opposite the title. */
  brand?: ReactNode;
  footer?: ReactNode;
  orientation?: 'portrait' | 'landscape';
  fileName?: string;
}

const A4 = { short: 210, long: 297 };
const MARGIN = 12;
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];
/** CSS pixels in a millimeter. */
const MM = 96 / 25.4;
const VIEWPORT_PADDING = 28;
/** Pages drawn on each side of the current one; the rest are blank paper until reached. */
const NEARBY = 3;

/** A print preview: what is on screen is, page for page, what comes out of the printer. */
export function ReportViewer<T>(props: ReportProps<T>) {
  const { title, data, columns, groupBy, sort, orientation = 'portrait' } = props;
  const t = useMessages(reportMessages);
  const format = useFormat();
  const { dir } = useNasaq();
  const viewport = useRef<HTMLDivElement>(null);
  const [measure, size] = useElementSize<HTMLDivElement>(viewport);
  // Pages follow the available width until a zoom level is chosen.
  const [chosenZoom, setZoom] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [isPrinting, setPrinting] = useState(false);
  const width = orientation === 'portrait' ? A4.short : A4.long;
  const height = orientation === 'portrait' ? A4.long : A4.short;
  const fitted = size.width > 0 ? (size.width - VIEWPORT_PADDING) / (width * MM) : 1;
  const zoom = chosenZoom ?? Math.max(0.3, Math.min(1, fitted));
  const smaller = ZOOMS.findLast((level) => level < zoom - 0.01);
  const larger = ZOOMS.find((level) => level > zoom + 0.01);

  const summary = useMemo(
    () => columns.flatMap(({ field, summary: type }) => (type ? [{ field, type }] : [])),
    [columns],
  );
  const pages = useMemo(
    () =>
      paginate(data, {
        height: height - MARGIN * 2,
        groupBy: groupBy ?? [],
        ...(sort ? { sort } : {}),
        summary,
      }),
    [data, height, groupBy, sort, summary],
  );

  const text = { yes: t('reports.yes'), no: t('reports.no') };
  const show = (column: ReportColumn<T>, value: unknown) =>
    displayValue(column, value, format, text);
  const groupLabel = (field: string, value: unknown) => {
    const column = columns.find((item) => item.field === field);
    const label = column ? show(column, value) : String(value ?? '');
    return { title: column?.title ?? '', label: label || t('reports.blank') };
  };

  function goTo(target: number) {
    const next = Math.max(0, Math.min(pages.length - 1, target));
    const element = viewport.current?.children[next] as HTMLElement | undefined;
    if (element && viewport.current) {
      viewport.current.scrollTop = element.offsetTop - viewport.current.offsetTop - 12;
    }
    setPage(next);
  }

  function print() {
    // The copy sent to the printer needs every page, so all of them are drawn first.
    flushSync(() => setPrinting(true));
    if (viewport.current) printPages(viewport.current, orientation);
    setPrinting(false);
  }

  function exportXlsx() {
    const table = {
      columns: columns.map((column) => {
        const numberFormat = excelFormatOf(column.format);
        return {
          title: column.title,
          ...(column.type ? { type: column.type } : {}),
          ...(numberFormat ? { numberFormat } : {}),
        };
      }),
      rows: data.map((row) =>
        columns.map((column) => {
          const value = getValue(row, column.field);
          const isTyped = (column.type === 'number' || column.type === 'date') && !column.options;
          return isTyped ? value : show(column, value);
        }),
      ),
    };
    const name = props.fileName ?? title;
    downloadBlob(toXlsxBlob(table, { rtl: dir === 'rtl', sheetName: title }), `${name}.xlsx`);
  }

  const alignOf = (column: ReportColumn<T>) =>
    column.align ?? (column.type === 'number' ? 'end' : 'start');
  const totalCells = (values: SummaryValues) =>
    columns.map((column) => {
      const value = column.summary
        ? values[summaryKey({ field: column.field, type: column.summary })]
        : null;
      const label =
        value === null || value === undefined
          ? ''
          : column.summary === 'count'
            ? format.number(value)
            : show(column, value);
      return { field: column.field, align: alignOf(column), label };
    });

  function renderBlock(block: ReportBlock<T>, key: number) {
    const style = { height: `${HEIGHTS[block.kind]}mm` };
    if (block.kind === 'row') {
      return (
        <div key={key} role="row" className="nq-report__row" style={style}>
          {columns.map((column) => (
            <div key={column.field} role="cell" className={`is-${alignOf(column)}`}>
              {show(column, getValue(block.row, column.field))}
            </div>
          ))}
        </div>
      );
    }
    if (block.kind === 'group') {
      const { title: name, label } = groupLabel(block.node.field, block.node.value);
      return (
        <div key={key} role="row" className="nq-report__group" style={style}>
          <div role="cell" style={{ paddingInlineStart: `${block.node.level * 5 + 1.5}mm` }}>
            {name}: <strong>{label}</strong>
            <span>{t('reports.count', { count: format.number(block.node.count) })}</span>
          </div>
        </div>
      );
    }
    const isGrand = block.kind === 'grandTotal';
    const caption = isGrand
      ? t('reports.grandTotal')
      : t('reports.groupTotal', {
          name: groupLabel(block.node.field, block.node.value).label,
        });
    const cells = totalCells(isGrand ? block.summary : block.node.summary);
    const captionSpan = Math.max(
      1,
      cells.findIndex((cell) => cell.label !== ''),
    );
    return (
      <div
        key={key}
        role="row"
        className={isGrand ? 'nq-report__grand' : 'nq-report__total'}
        style={style}
      >
        <div role="cell" style={{ gridColumn: `span ${captionSpan}` }}>
          {caption}
        </div>
        {cells.slice(captionSpan).map((cell) => (
          <div key={cell.field} role="cell" className={`is-${cell.align}`}>
            {cell.label}
          </div>
        ))}
      </div>
    );
  }

  function renderPage(blocks: ReportBlock<T>[], index: number) {
    return (
      <>
        {index === 0 && (
          <header className="nq-report__title" style={{ height: `${HEIGHTS.title}mm` }}>
            <div>
              <h2>{title}</h2>
              {props.parameters?.map((parameter) => (
                <p key={parameter.label}>
                  {parameter.label}: {parameter.value}
                </p>
              ))}
            </div>
            <div>{props.brand}</div>
          </header>
        )}
        <div role="table" className="nq-report__table">
          <div role="row" className="nq-report__head" style={{ height: `${HEIGHTS.tableHead}mm` }}>
            {columns.map((column) => (
              <div key={column.field} role="columnheader" className={`is-${alignOf(column)}`}>
                {column.title}
              </div>
            ))}
          </div>
          {blocks.map(renderBlock)}
          {data.length === 0 && <p className="nq-report__empty">{t('reports.empty')}</p>}
        </div>
        <footer className="nq-report__footer" style={{ height: `${HEIGHTS.footer}mm` }}>
          <span>
            {props.footer ?? t('reports.printedAt', { date: format.dateTime(new Date()) })}
          </span>
          <span>
            {t('reports.page', {
              page: format.number(index + 1),
              total: format.number(pages.length),
            })}
          </span>
        </footer>
      </>
    );
  }

  return (
    <div className="nq-report">
      <div className="nq-report__bar" role="toolbar" aria-label={title}>
        <Button variant="primary" icon="print" onClick={print}>
          {t('reports.print')}
        </Button>
        <Button icon="table" onClick={exportXlsx}>
          {t('reports.export')}
        </Button>
        <div className="nq-report__pages">
          <IconButton
            size="sm"
            icon="chevronStart"
            label={t('reports.previousPage')}
            disabled={page === 0}
            onClick={() => goTo(page - 1)}
          />
          <span aria-live="polite">
            {t('reports.page', {
              page: format.number(page + 1),
              total: format.number(pages.length),
            })}
          </span>
          <IconButton
            size="sm"
            icon="chevronEnd"
            label={t('reports.nextPage')}
            disabled={page >= pages.length - 1}
            onClick={() => goTo(page + 1)}
          />
        </div>
        <div className="nq-report__zoom">
          <IconButton
            size="sm"
            icon="minus"
            label={t('reports.zoomOut')}
            disabled={smaller === undefined}
            onClick={() => setZoom(smaller ?? zoom)}
          />
          <button type="button" title={t('reports.fitWidth')} onClick={() => setZoom(null)}>
            {format.percent(zoom, { maximumFractionDigits: 0 })}
          </button>
          <IconButton
            size="sm"
            icon="plus"
            label={t('reports.zoomIn')}
            disabled={larger === undefined}
            onClick={() => setZoom(larger ?? zoom)}
          />
        </div>
      </div>
      <div
        ref={measure}
        className="nq-report__viewport"
        onScroll={(event) => {
          const { scrollTop, scrollHeight, scrollTopMax } = event.currentTarget as HTMLElement & {
            scrollTopMax?: number;
          };
          const max = scrollTopMax ?? scrollHeight - event.currentTarget.clientHeight;
          const ratio = max > 0 ? scrollTop / scrollHeight : 0;
          // The last page may never reach the top, so the end counts as being on it.
          setPage(
            scrollTop >= max - 1
              ? pages.length - 1
              : Math.min(pages.length - 1, Math.round(ratio * pages.length)),
          );
        }}
      >
        {pages.map((blocks, index) => (
          <article
            // biome-ignore lint/suspicious/noArrayIndexKey: pages have no identity but their number
            key={index}
            className="nq-report__page"
            style={
              {
                width: `${width}mm`,
                height: `${height}mm`,
                padding: `${MARGIN}mm`,
                zoom,
                '--nq-report-columns': columns
                  .map((column) => `minmax(0, ${column.width ?? 1}fr)`)
                  .join(' '),
              } as CSSProperties
            }
          >
            {(isPrinting || Math.abs(index - page) <= NEARBY) && renderPage(blocks, index)}
          </article>
        ))}
      </div>
    </div>
  );
}

/** Prints a copy of the pages alone, leaving the application around them untouched. */
function printPages(source: HTMLElement, orientation: 'portrait' | 'landscape'): void {
  const copy = document.createElement('div');
  copy.className = 'nq-print-root';
  for (const page of source.children) {
    const clone = page.cloneNode(true) as HTMLElement;
    clone.style.zoom = '1';
    copy.append(clone);
  }
  const style = document.createElement('style');
  style.textContent = `@page { size: A4 ${orientation}; margin: 0; }`;
  document.head.append(style);
  document.body.append(copy);
  document.documentElement.classList.add('nq-printing');
  const clean = () => {
    copy.remove();
    style.remove();
    document.documentElement.classList.remove('nq-printing');
  };
  window.addEventListener('afterprint', clean, { once: true });
  window.print();
}
