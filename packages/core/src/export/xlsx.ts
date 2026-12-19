import { toDate } from '../data/value';
import type { ExportColumn, ExportTable } from './table';
import { createZip } from './zip';

export interface XlsxOptions {
  sheetName?: string;
  rtl?: boolean;
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const DOC_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const SHEET_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const MIME = `${SHEET_TYPE.replace('spreadsheetml', 'spreadsheetml.sheet')}`;
const MAX_CELL_LENGTH = 32_767;

const escapeXml = (text: string) =>
  text
    // Control characters are illegal in XML 1.0 and make Excel reject the file.
    // biome-ignore lint/suspicious/noControlCharactersInRegex: removing them is the point
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export function columnLetter(index: number): string {
  let letters = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return letters;
}

/** Excel stores dates as days since 1899-12-30, without a time zone. */
function excelDate(date: Date): number {
  const local = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
  );
  return local / 86_400_000 + 25_569;
}

function cellXml(ref: string, value: unknown, column: ExportColumn, style: number): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'boolean') return `<c r="${ref}" t="b"><v>${value ? 1 : 0}</v></c>`;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? `<c r="${ref}" s="${style}"><v>${value}</v></c>` : '';
  }
  if (column.type === 'date' || value instanceof Date) {
    const date = toDate(value);
    if (date) return `<c r="${ref}" s="${style}"><v>${excelDate(date)}</v></c>`;
  }
  const text = escapeXml(String(value).slice(0, MAX_CELL_LENGTH));
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

const SHEET_NAME_FORBIDDEN = /[\\/?*[\]:]/g;

/** A real .xlsx: typed cells, bold frozen header, filter buttons and optional RTL sheet. */
export function toXlsx(table: ExportTable, options: XlsxOptions = {}): Uint8Array<ArrayBuffer> {
  const { columns, rows } = table;
  const sheetName = (options.sheetName ?? 'Sheet1').replace(SHEET_NAME_FORBIDDEN, ' ').slice(0, 31);

  // Styles 0 and 1 are "default" and "header"; each distinct number format follows.
  const formats = [
    ...new Set(
      columns
        .map((column) => column.numberFormat ?? (column.type === 'date' ? 'yyyy-mm-dd' : ''))
        .filter(Boolean),
    ),
  ];
  const styles = columns.map((column) => {
    const index = formats.indexOf(
      column.numberFormat ?? (column.type === 'date' ? 'yyyy-mm-dd' : ''),
    );
    return index < 0 ? 0 : index + 2;
  });

  const headRows = table.headRows ?? [columns.map((column) => column.title)];
  const head = headRows
    .map((titles, r) => {
      const cells = columns.map((_, i) => {
        const title = escapeXml(titles[i] ?? '');
        return `<c r="${columnLetter(i)}${r + 1}" s="1" t="inlineStr"><is><t>${title}</t></is></c>`;
      });
      return `<row r="${r + 1}">${cells.join('')}</row>`;
    })
    .join('');
  const firstRow = headRows.length + 1;
  const body = rows
    .map((row, r) => {
      const cells = columns.map((column, i) => {
        const ref = `${columnLetter(i)}${r + firstRow}`;
        // Readers expect the cells under a merge to exist, even though they are empty.
        return (
          cellXml(ref, row[i], column, styles[i] ?? 0) || (table.merges ? `<c r="${ref}"/>` : '')
        );
      });
      return `<row r="${r + firstRow}">${cells.join('')}</row>`;
    })
    .join('');
  const frozen = table.frozenColumns ?? 0;
  const pane =
    `<pane${frozen ? ` xSplit="${frozen}"` : ''} ySplit="${headRows.length}" ` +
    `topLeftCell="${columnLetter(frozen)}${firstRow}" ` +
    `activePane="${frozen ? 'bottomRight' : 'bottomLeft'}" state="frozen"/>`;
  const merges = (table.merges ?? []).map(
    ({ fromRow, toRow, fromColumn, toColumn }) =>
      `<mergeCell ref="${columnLetter(fromColumn)}${fromRow + 1}:${columnLetter(toColumn)}${toRow + 1}"/>`,
  );
  const lastCell = `${columnLetter(Math.max(columns.length - 1, 0))}${rows.length + 1}`;

  const sheet =
    `${XML}<worksheet xmlns="${MAIN}">` +
    `<sheetViews><sheetView workbookViewId="0"${options.rtl ? ' rightToLeft="1"' : ''}>` +
    `${pane}</sheetView></sheetViews>` +
    (columns.length
      ? `<cols>${columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width ?? 18}" customWidth="1"/>`).join('')}</cols>`
      : '') +
    `<sheetData>${head}${body}</sheetData>` +
    // Filter buttons need exactly one row of titles.
    (columns.length && !table.headRows ? `<autoFilter ref="A1:${lastCell}"/>` : '') +
    (merges.length ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : '') +
    `</worksheet>`;

  const stylesXml =
    `${XML}<styleSheet xmlns="${MAIN}">` +
    (formats.length
      ? `<numFmts count="${formats.length}">${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${escapeXml(f)}"/>`).join('')}</numFmts>`
      : '') +
    `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFEFEFEF"/></patternFill></fill></fills>` +
    `<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>` +
    `<cellXfs count="${formats.length + 2}"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/>` +
    `${formats.map((_, i) => `<xf numFmtId="${164 + i}" applyNumberFormat="1"/>`).join('')}</cellXfs></styleSheet>`;

  return createZip({
    '[Content_Types].xml': `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${SHEET_TYPE}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${SHEET_TYPE}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${SHEET_TYPE}.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${DOC_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${MAIN}" xmlns:r="${DOC_REL}"><sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${DOC_REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${DOC_REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': sheet,
    'xl/styles.xml': stylesXml,
  });
}

export function toXlsxBlob(table: ExportTable, options?: XlsxOptions): Blob {
  return new Blob([toXlsx(table, options)], { type: MIME });
}
