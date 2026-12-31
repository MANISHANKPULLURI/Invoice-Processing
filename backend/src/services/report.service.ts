import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Invoice } from '../schemas/workflow.schema';
import { formatMoney } from '../utils/currency';
import { MoneyTally, formatTotals } from '../utils/money-totals';
import type { Vendor } from '../schemas/procurement.schema';
import { summariseFindings, summariseVendorsAtRisk } from './insights.service';
import type { BatchDetail } from './batch.service';

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 48;
const BOX_PAD = 12;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BODY_SIZE = 9.5;
const LINE_HEIGHT = 13;

interface Layout {
  doc: PDFDocument;
  regular: PDFFont;
  bold: PDFFont;
  page: PDFPage;
  y: number;
}

/**
 * Makes text safe for the standard PDF fonts: rupee sign becomes Rs and other symbols become ?.
 */
function pdfText(value: string): string {
  return value
    .replace(/\u20B9/g, 'Rs ')
    .replace(/\u20AC/g, 'EUR ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

/**
 * Formats an amount in its own currency for the report.
 */
function money(minor: number | null, currency: string | null = null): string {
  return minor === null ? '-' : formatMoney(minor, currency);
}

/**
 * Adds up the totals of some invoices, one total per currency, and writes them on one line.
 */
function totalsText(invoices: Invoice[]): string {
  const tally = new MoneyTally();
  for (const invoice of invoices) {
    tally.add(invoice.fields?.currency ?? null, invoice.fields?.total ?? 0);
  }
  return formatTotals(tally.totals());
}

/**
 * Splits text into lines that fit the given width.
 */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of pdfText(text).split(' ')) {
    const candidate = line === '' ? word : `${line} ${word}`;
    if (font.widthOfTextAtSize(candidate, size) <= width || line === '') {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line !== '') {
    lines.push(line);
  }
  return lines;
}

/**
 * Cuts text so it fits in a table cell, ending with three dots when shortened.
 */
function fit(text: string, font: PDFFont, size: number, width: number): string {
  const clean = pdfText(text);
  if (font.widthOfTextAtSize(clean, size) <= width) {
    return clean;
  }
  let cut = clean;
  while (cut.length > 1 && font.widthOfTextAtSize(`${cut}...`, size) > width) {
    cut = cut.slice(0, -1);
  }
  return `${cut}...`;
}

/**
 * Starts a new page when fewer than the needed points remain.
 */
function ensureSpace(layout: Layout, needed: number): void {
  if (layout.y - needed < MARGIN + 24) {
    layout.page = layout.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    layout.y = PAGE_HEIGHT - MARGIN - 18;
  }
}

/**
 * Adds vertical space.
 */
function gap(layout: Layout, points: number): void {
  layout.y -= points;
}

const INK = rgb(0.07, 0.08, 0.1);
const MUTED = rgb(0.4, 0.42, 0.46);
const RULE = rgb(0.8, 0.82, 0.85);
const SHADE = rgb(0.94, 0.95, 0.96);
const WHITE = rgb(1, 1, 1);
const ACCENT = rgb(0.145, 0.388, 0.922);
const DECISION_COLOUR: Record<string, ReturnType<typeof rgb>> = {
  APPROVE: rgb(0.02, 0.47, 0.3),
  HOLD: rgb(0.72, 0.42, 0),
  REJECT: rgb(0.75, 0.1, 0.1),
};
const BAND_HEIGHT = 96;
const ZAMP_TOP = 'M0 16.815L9.23561 0H49L39.7644 16.815H0Z';
const ZAMP_BOTTOM = 'M0 39.1603L9.23561 22.3438H49L39.7644 39.1603H0Z';

interface Column {
  label: string;
  x: number;
  width: number;
  right?: boolean;
}

type BoxRow =
  | { kind: 'kv'; label: string; value: string; colour?: ReturnType<typeof rgb> }
  | { kind: 'text'; text: string; bold?: boolean; muted?: boolean }
  | { kind: 'cells'; columns: Column[]; cells: string[]; header: boolean };

interface BoxOptions {
  title?: string;
  tag?: { text: string; colour: ReturnType<typeof rgb> };
  rows: BoxRow[];
  repeat?: BoxRow;
}

const REGISTER: Column[] = [
  { label: 'No', x: 0, width: 24 },
  { label: 'File', x: 24, width: 120 },
  { label: 'Invoice no', x: 144, width: 80 },
  { label: 'Vendor', x: 224, width: 112 },
  { label: 'Total', x: 336, width: 78, right: true },
  { label: 'Decision', x: 414, width: 73 },
];

const FINDINGS: Column[] = [
  { label: 'Rule', x: 0, width: 230 },
  { label: 'Invoices', x: 230, width: 80, right: true },
  { label: 'Amount at risk', x: 310, width: 177, right: true },
];

const FINDING_NAMES: Record<string, string> = {
  DOC_RECEIPT: 'Document is a receipt',
  DOC_NOT_INVOICE: 'Not a tax invoice',
  MISSING_FIELD: 'Required details missing',
  TEXT_MISMATCH: 'Values not found in the PDF text',
  INVALID_VALUE: 'Impossible value',
  ARITHMETIC: 'Totals do not add up',
  UNKNOWN_VENDOR: 'Vendor not approved',
  BANK_MISMATCH: 'Bank details changed',
  DUPLICATE: 'Duplicate of an approved invoice',
  POSSIBLE_DUPLICATE: 'Possible duplicate',
  PO_INVALID: 'PO missing or wrong',
  ITEM_MISMATCH: 'Items beyond the PO',
  CHARGE_NOT_ALLOWED: 'Charges not allowed on the PO',
  OVER_PO_LIMIT: 'Over the PO balance',
  ABOVE_APPROVAL_LIMIT: 'Above the approval limit',
};

const CHART_COLORS = [
  rgb(0.145, 0.388, 0.922),
  rgb(0.055, 0.647, 0.914),
  rgb(0.078, 0.722, 0.651),
  rgb(0.961, 0.62, 0.043),
  rgb(0.937, 0.267, 0.267),
  rgb(0.545, 0.361, 0.965),
  rgb(0.133, 0.773, 0.369),
  rgb(0.392, 0.455, 0.545),
  rgb(0.925, 0.282, 0.6),
  rgb(0.631, 0.384, 0.027),
];

const SUMMARY: Column[] = [
  { label: 'Outcome', x: 0, width: 200 },
  { label: 'Invoices', x: 200, width: 90, right: true },
  { label: 'Amount', x: 290, width: 197, right: true },
];

/**
 * Names the decision shown in the report.
 */
function decisionLabel(invoice: Invoice): string {
  if (invoice.status !== 'DECIDED' || invoice.decision === null) {
    return 'PENDING';
  }
  return invoice.decision === 'CORRECTION_REQUESTED' ? 'CORRECTION' : invoice.decision;
}

/**
 * Returns how tall one box row is.
 */
function rowHeight(layout: Layout, row: BoxRow, width: number): number {
  if (row.kind === 'kv') {
    return wrap(row.value, layout.regular, BODY_SIZE, width - 110).length * LINE_HEIGHT + 2;
  }
  if (row.kind === 'text') {
    const font = row.bold ? layout.bold : layout.regular;
    return wrap(row.text, font, BODY_SIZE, width).length * LINE_HEIGHT + 2;
  }
  return LINE_HEIGHT + 8;
}

/**
 * Draws the rows of one box chunk, from the given top edge downward.
 */
function drawRows(layout: Layout, rows: BoxRow[], rowsTop: number): void {
  const x0 = MARGIN + BOX_PAD;
  const width = CONTENT_WIDTH - BOX_PAD * 2;
  let y = rowsTop;
  for (const row of rows) {
    if (row.kind === 'kv') {
      const lines = wrap(row.value, layout.regular, BODY_SIZE, width - 110);
      for (const [index, line] of lines.entries()) {
        const baseline = y - 9;
        if (index === 0 && row.label !== '') {
          layout.page.drawText(pdfText(row.label), {
            x: x0,
            y: baseline,
            size: BODY_SIZE,
            font: layout.bold,
            color: MUTED,
          });
        }
        layout.page.drawText(line, {
          x: x0 + 110,
          y: baseline,
          size: BODY_SIZE,
          font: layout.regular,
          color: row.colour ?? INK,
        });
        y -= LINE_HEIGHT;
      }
      y -= 2;
    } else if (row.kind === 'text') {
      const font = row.bold ? layout.bold : layout.regular;
      for (const line of wrap(row.text, font, BODY_SIZE, width)) {
        layout.page.drawText(line, {
          x: x0,
          y: y - 9,
          size: BODY_SIZE,
          font,
          color: row.muted ? MUTED : INK,
        });
        y -= LINE_HEIGHT;
      }
      y -= 2;
    } else {
      const font = row.header ? layout.bold : layout.regular;
      const rowTall = LINE_HEIGHT + 8;
      if (row.header) {
        layout.page.drawRectangle({ x: x0, y: y - rowTall, width, height: rowTall, color: SHADE });
      }
      for (const [index, column] of row.columns.entries()) {
        const text = fit(row.cells[index] ?? '', font, BODY_SIZE, column.width - 8);
        const colour =
          column.label === 'Decision' && !row.header ? DECISION_COLOUR[text] : undefined;
        const textFont = colour ? layout.bold : font;
        const x = column.right
          ? x0 + column.x + column.width - 4 - textFont.widthOfTextAtSize(text, BODY_SIZE)
          : x0 + column.x + 4;
        layout.page.drawText(text, {
          x,
          y: y - 14,
          size: BODY_SIZE,
          font: textFont,
          color: colour ?? INK,
        });
      }
      y -= rowTall;
      layout.page.drawLine({
        start: { x: x0, y },
        end: { x: x0 + width, y },
        thickness: 0.4,
        color: RULE,
      });
    }
  }
}

/**
 * Draws one bordered box with an optional title and tag, continuing on the next page when the rows do not fit.
 */
function drawBox(layout: Layout, options: BoxOptions): void {
  const width = CONTENT_WIDTH - BOX_PAD * 2;
  const titleHeight = options.title ? 26 : 0;
  const pending = [...options.rows];
  const total =
    BOX_PAD * 2 +
    titleHeight +
    options.rows.reduce((sum, row) => sum + rowHeight(layout, row, width), 0);
  if (total < PAGE_HEIGHT - MARGIN * 2 - 60 && layout.y - total < MARGIN + 24) {
    layout.page = layout.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    layout.y = PAGE_HEIGHT - MARGIN - 18;
  }
  let first = true;
  while (pending.length > 0) {
    const used = first ? titleHeight : 0;
    const bottomLimit = MARGIN + 24;
    const chunk: BoxRow[] = !first && options.repeat ? [options.repeat] : [];
    const carried = chunk.length;
    let height = BOX_PAD * 2 + used + (chunk[0] ? rowHeight(layout, chunk[0], width) : 0);
    const first_row = pending[0];
    if (first_row && layout.y - (height + rowHeight(layout, first_row, width)) < bottomLimit) {
      layout.page = layout.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      layout.y = PAGE_HEIGHT - MARGIN - 18;
    }
    while (pending.length > 0) {
      const next = pending[0];
      if (!next) {
        break;
      }
      const nextHeight = rowHeight(layout, next, width);
      if (chunk.length > carried && layout.y - (height + nextHeight) < bottomLimit) {
        break;
      }
      chunk.push(next);
      pending.shift();
      height += nextHeight;
    }
    const top = layout.y;
    layout.page.drawRectangle({
      x: MARGIN,
      y: top - height,
      width: CONTENT_WIDTH,
      height,
      color: WHITE,
      borderColor: RULE,
      borderWidth: 0.8,
    });
    let inner = top - BOX_PAD;
    if (first && options.title) {
      layout.page.drawRectangle({ x: MARGIN, y: top - 26, width: 3, height: 26, color: ACCENT });
      layout.page.drawText(pdfText(options.title), {
        x: MARGIN + BOX_PAD,
        y: top - 18,
        size: 10.5,
        font: layout.bold,
        color: INK,
      });
      if (options.tag) {
        const tagWidth = layout.bold.widthOfTextAtSize(pdfText(options.tag.text), 9);
        layout.page.drawText(pdfText(options.tag.text), {
          x: MARGIN + CONTENT_WIDTH - BOX_PAD - tagWidth,
          y: top - 18,
          size: 9,
          font: layout.bold,
          color: options.tag.colour,
        });
      }
      layout.page.drawLine({
        start: { x: MARGIN, y: top - 26 },
        end: { x: MARGIN + CONTENT_WIDTH, y: top - 26 },
        thickness: 0.4,
        color: RULE,
      });
      inner = top - 26 - BOX_PAD;
    }
    drawRows(layout, chunk, inner);
    layout.y = top - height - 10;
    first = false;
  }
}

/**
 * Writes a numbered section heading with an accent marker and a rule under it.
 */
function sectionHeading(layout: Layout, text: string): void {
  ensureSpace(layout, 170);
  gap(layout, 12);
  layout.page.drawRectangle({ x: MARGIN, y: layout.y - 2, width: 3, height: 15, color: ACCENT });
  layout.page.drawText(pdfText(text), {
    x: MARGIN + 10,
    y: layout.y,
    size: 13,
    font: layout.bold,
    color: INK,
  });
  layout.y -= 20;
}

/**
 * Draws the Zamp mark at the given top-left point.
 */
function drawZampMark(layout: Layout, x: number, top: number, scale: number): void {
  for (const path of [ZAMP_TOP, ZAMP_BOTTOM]) {
    layout.page.drawSvgPath(path, { x, y: top, scale, color: WHITE });
  }
}

/**
 * Draws the blue title band on the first page with the report title and the Zamp AI mark.
 */
function writeBand(layout: Layout, batch: BatchDetail): void {
  const page = layout.page;
  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - BAND_HEIGHT,
    width: PAGE_WIDTH,
    height: BAND_HEIGHT,
    color: ACCENT,
  });
  page.drawText('Invoice batch report', {
    x: MARGIN,
    y: PAGE_HEIGHT - 48,
    size: 22,
    font: layout.bold,
    color: WHITE,
  });
  const subtitle = batch.name
    ? `${batch.name}  -  Run ${batch.id.slice(0, 8)}  -  prepared for Zamp AI`
    : `Run ${batch.id.slice(0, 8)}  -  prepared for Zamp AI`;
  page.drawText(fit(subtitle, layout.regular, 10, PAGE_WIDTH - MARGIN * 2 - 120), {
    x: MARGIN,
    y: PAGE_HEIGHT - 68,
    size: 10,
    font: layout.regular,
    color: rgb(0.86, 0.91, 1),
  });
  const label = 'Zamp AI';
  const labelWidth = layout.bold.widthOfTextAtSize(label, 15);
  page.drawText(label, {
    x: PAGE_WIDTH - MARGIN - labelWidth,
    y: PAGE_HEIGHT - 52,
    size: 15,
    font: layout.bold,
    color: WHITE,
  });
  drawZampMark(layout, PAGE_WIDTH - MARGIN - labelWidth - 34, PAGE_HEIGHT - 34, 0.55);
  layout.y = PAGE_HEIGHT - BAND_HEIGHT - 24;
}

/**
 * Draws four boxed figures: invoices, approved, on hold and rejected.
 */
function writeFigures(layout: Layout, invoices: Invoice[]): void {
  const count = (decision: string): number =>
    invoices.filter((invoice) => decisionLabel(invoice) === decision).length;
  const figures: Array<[string, number, ReturnType<typeof rgb>]> = [
    ['Invoices', invoices.length, INK],
    ['Approved', count('APPROVE'), DECISION_COLOUR.APPROVE ?? INK],
    ['On hold', count('HOLD'), DECISION_COLOUR.HOLD ?? INK],
    ['Rejected', count('REJECT'), DECISION_COLOUR.REJECT ?? INK],
  ];
  const gapWidth = 10;
  const width = (CONTENT_WIDTH - gapWidth * 3) / 4;
  for (const [index, [label, value, colour]] of figures.entries()) {
    const x = MARGIN + index * (width + gapWidth);
    layout.page.drawRectangle({
      x,
      y: layout.y - 40,
      width,
      height: 50,
      borderColor: RULE,
      borderWidth: 0.8,
      color: WHITE,
    });
    layout.page.drawText(label, {
      x: x + 10,
      y: layout.y - 6,
      size: 8.5,
      font: layout.regular,
      color: MUTED,
    });
    layout.page.drawText(String(value), {
      x: x + 10,
      y: layout.y - 30,
      size: 20,
      font: layout.bold,
      color: colour,
    });
  }
  layout.y -= 56;
}

/**
 * Writes the run details section as one box of label and value rows.
 */
function writeRunDetails(layout: Layout, batch: BatchDetail): void {
  sectionHeading(layout, '1. Run details');
  drawBox(layout, {
    rows: [
      ...(batch.name ? [{ kind: 'kv' as const, label: 'Run name', value: batch.name }] : []),
      { kind: 'kv', label: 'Run reference', value: batch.id },
      {
        kind: 'kv',
        label: 'Submitted by',
        value: `${batch.submitterName} (${batch.submitterEmail})`,
      },
      { kind: 'kv', label: 'Uploaded', value: batch.createdAt },
      { kind: 'kv', label: 'Report created', value: new Date().toISOString() },
      { kind: 'kv', label: 'Invoices in run', value: String(batch.invoices.length) },
    ],
  });
}

/**
 * Writes the summary section as one box with a table of counts and amounts per outcome.
 */
function writeSummary(layout: Layout, invoices: Invoice[]): void {
  sectionHeading(layout, '2. Summary');
  const outcomes: Array<[string, string]> = [
    ['Approve', 'APPROVE'],
    ['Hold', 'HOLD'],
    ['Reject', 'REJECT'],
    ['Correction requested', 'CORRECTION'],
    ['Still processing', 'PENDING'],
  ];
  const rows: BoxRow[] = [
    { kind: 'cells', columns: SUMMARY, cells: SUMMARY.map((column) => column.label), header: true },
  ];
  for (const [label, decision] of outcomes) {
    const matching = invoices.filter((invoice) => decisionLabel(invoice) === decision);
    rows.push({
      kind: 'cells',
      columns: SUMMARY,
      cells: [label, String(matching.length), totalsText(matching)],
      header: false,
    });
  }
  rows.push({
    kind: 'cells',
    columns: SUMMARY,
    cells: ['Total', String(invoices.length), totalsText(invoices)],
    header: true,
  });
  drawBox(layout, { rows });
}

/**
 * Writes the findings section: which rules held or rejected the most invoices, and the money behind them.
 */
function writeFindings(layout: Layout, invoices: Invoice[]): void {
  sectionHeading(layout, '3. Findings and amount at risk');
  const findings = summariseFindings(invoices);
  if (findings.length === 0) {
    drawBox(layout, {
      rows: [{ kind: 'text', text: 'No invoice in this run is on hold or rejected.', muted: true }],
    });
    return;
  }
  const header: BoxRow = {
    kind: 'cells',
    columns: FINDINGS,
    cells: FINDINGS.map((column) => column.label),
    header: true,
  };
  const rows: BoxRow[] = [header];
  for (const finding of findings) {
    rows.push({
      kind: 'cells',
      columns: FINDINGS,
      cells: [
        `${FINDING_NAMES[finding.code] ?? finding.code} (${finding.code})`,
        String(finding.invoices),
        formatTotals(finding.amounts),
      ],
      header: false,
    });
  }
  rows.push({
    kind: 'text',
    text: 'Counts cover held and rejected invoices. An invoice with two problems is counted under both.',
    muted: true,
  });
  const vendors = summariseVendorsAtRisk(invoices);
  for (const [index, vendor] of vendors.entries()) {
    rows.push({
      kind: 'kv',
      label: index === 0 ? 'Vendors at risk' : '',
      value: `${vendor.vendor}: ${vendor.invoices} ${vendor.invoices === 1 ? 'invoice' : 'invoices'}, ${formatTotals(vendor.amounts)}`,
    });
  }
  drawBox(layout, { rows, repeat: header });
}

/**
 * Finds the approved vendor record that matches an invoice's GSTIN or name.
 */
function findVendor(vendors: Vendor[], invoice: Invoice): Vendor | undefined {
  const gstin = invoice.fields?.gstin?.toUpperCase().replace(/\s+/g, '');
  const name = invoice.fields?.vendorName?.trim().toLowerCase();
  return vendors.find(
    (vendor) =>
      (gstin !== undefined && vendor.gstin === gstin) ||
      (name !== undefined && vendor.name.toLowerCase() === name),
  );
}

/**
 * Draws one pie slice path for the findings chart, with angles in radians and y pointing down.
 */
function pieSlicePath(start: number, sweep: number, radius: number): string {
  const x1 = radius * Math.cos(start);
  const y1 = radius * Math.sin(start);
  const x2 = radius * Math.cos(start + sweep);
  const y2 = radius * Math.sin(start + sweep);
  const large = sweep > Math.PI ? 1 : 0;
  return `M 0 0 L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

/**
 * Writes the findings charts section: a pie chart of the share of findings and a bar chart of invoices per rule.
 */
function writeCharts(layout: Layout, invoices: Invoice[]): void {
  sectionHeading(layout, '7. Findings charts');
  const findings = summariseFindings(invoices);
  if (findings.length === 0) {
    drawBox(layout, {
      rows: [{ kind: 'text', text: 'No invoice in this run is on hold or rejected.', muted: true }],
    });
    return;
  }
  const total = findings.reduce((sum, finding) => sum + finding.invoices, 0);
  const most = Math.max(...findings.map((finding) => finding.invoices), 1);
  const innerWidth = CONTENT_WIDTH - BOX_PAD * 2;
  const pieHeight = 26 + Math.max(150, findings.length * 13) + BOX_PAD;
  ensureSpace(layout, pieHeight + 290 + 12);
  const nameOf = (code: string): string => FINDING_NAMES[code] ?? code;

  const pieTop = layout.y;
  layout.page.drawRectangle({
    x: MARGIN,
    y: pieTop - pieHeight,
    width: CONTENT_WIDTH,
    height: pieHeight,
    color: WHITE,
    borderColor: RULE,
    borderWidth: 0.8,
  });
  layout.page.drawRectangle({ x: MARGIN, y: pieTop - 26, width: 3, height: 26, color: ACCENT });
  layout.page.drawText('Share of findings by rule', {
    x: MARGIN + BOX_PAD,
    y: pieTop - 18,
    size: 10.5,
    font: layout.bold,
    color: INK,
  });
  layout.page.drawLine({
    start: { x: MARGIN, y: pieTop - 26 },
    end: { x: MARGIN + CONTENT_WIDTH, y: pieTop - 26 },
    thickness: 0.4,
    color: RULE,
  });
  const radius = 58;
  const cx = MARGIN + BOX_PAD + 70;
  const cy = pieTop - 26 - (pieHeight - 26) / 2;
  let angle = -Math.PI / 2;
  for (const [index, finding] of findings.entries()) {
    const sweep = (finding.invoices / total) * Math.PI * 2;
    const color = CHART_COLORS[index % CHART_COLORS.length] ?? ACCENT;
    if (findings.length === 1) {
      layout.page.drawCircle({ x: cx, y: cy, size: radius, color });
    } else {
      layout.page.drawSvgPath(pieSlicePath(angle, sweep, radius), {
        x: cx,
        y: cy,
        color,
        borderColor: WHITE,
        borderWidth: 0.8,
      });
    }
    angle += sweep;
  }
  const legendX = MARGIN + BOX_PAD + 160;
  const legendRight = MARGIN + CONTENT_WIDTH - BOX_PAD;
  const legendTop = pieTop - 26 - BOX_PAD;
  for (const [index, finding] of findings.entries()) {
    const rowTop = legendTop - index * 13;
    const color = CHART_COLORS[index % CHART_COLORS.length] ?? ACCENT;
    const share = Math.round((finding.invoices / total) * 100);
    layout.page.drawRectangle({
      x: legendX,
      y: rowTop - 8,
      width: 6,
      height: 6,
      color,
    });
    const count = String(finding.invoices);
    const pct = `${share}%`;
    const pctWidth = layout.regular.widthOfTextAtSize(pct, 8.5);
    const countWidth = layout.bold.widthOfTextAtSize(count, 8.5);
    const nameWidth = legendRight - legendX - 10 - countWidth - pctWidth - 16;
    layout.page.drawText(fit(nameOf(finding.code), layout.regular, 8.5, nameWidth), {
      x: legendX + 10,
      y: rowTop - 8,
      size: 8.5,
      font: layout.regular,
      color: INK,
    });
    layout.page.drawText(count, {
      x: legendRight - pctWidth - 8 - countWidth,
      y: rowTop - 8,
      size: 8.5,
      font: layout.bold,
      color: INK,
    });
    layout.page.drawText(pct, {
      x: legendRight - pctWidth,
      y: rowTop - 8,
      size: 8.5,
      font: layout.regular,
      color: MUTED,
    });
  }
  layout.y = pieTop - pieHeight - 10;

  const barHeight = 26 + findings.length * 15 + BOX_PAD;
  const barTop = layout.y;
  layout.page.drawRectangle({
    x: MARGIN,
    y: barTop - barHeight,
    width: CONTENT_WIDTH,
    height: barHeight,
    color: WHITE,
    borderColor: RULE,
    borderWidth: 0.8,
  });
  layout.page.drawRectangle({ x: MARGIN, y: barTop - 26, width: 3, height: 26, color: ACCENT });
  layout.page.drawText('Invoices per rule', {
    x: MARGIN + BOX_PAD,
    y: barTop - 18,
    size: 10.5,
    font: layout.bold,
    color: INK,
  });
  layout.page.drawLine({
    start: { x: MARGIN, y: barTop - 26 },
    end: { x: MARGIN + CONTENT_WIDTH, y: barTop - 26 },
    thickness: 0.4,
    color: RULE,
  });
  const labelX = MARGIN + BOX_PAD;
  const trackX = labelX + 162;
  const countWidth = 62;
  const trackWidth = innerWidth - 162 - countWidth - 8;
  for (const [index, finding] of findings.entries()) {
    const baseline = barTop - 26 - BOX_PAD + 4 - index * 15;
    const color = CHART_COLORS[index % CHART_COLORS.length] ?? ACCENT;
    layout.page.drawText(fit(nameOf(finding.code), layout.regular, 8.5, 154), {
      x: labelX,
      y: baseline,
      size: 8.5,
      font: layout.regular,
      color: INK,
    });
    layout.page.drawRectangle({
      x: trackX,
      y: baseline - 1.5,
      width: trackWidth,
      height: 8,
      color: SHADE,
    });
    layout.page.drawRectangle({
      x: trackX,
      y: baseline - 1.5,
      width: Math.max(2, (finding.invoices / most) * trackWidth),
      height: 8,
      color,
    });
    const countText = `${finding.invoices} ${finding.invoices === 1 ? 'invoice' : 'invoices'}`;
    layout.page.drawText(countText, {
      x: MARGIN + CONTENT_WIDTH - BOX_PAD - layout.bold.widthOfTextAtSize(countText, 8.5),
      y: baseline,
      size: 8.5,
      font: layout.bold,
      color: INK,
    });
  }
  layout.y = barTop - barHeight - 10;
}

/**
 * Writes one bordered box per company that appears in the run, with its record and its invoices.
 */
function writeVendors(layout: Layout, invoices: Invoice[], vendors: Vendor[]): void {
  sectionHeading(layout, '4. Vendor records');
  const groups = new Map<string, Invoice[]>();
  for (const invoice of invoices) {
    const vendor = findVendor(vendors, invoice);
    const key = vendor?.id ?? `unknown:${invoice.fields?.vendorName ?? 'not read'}`;
    groups.set(key, [...(groups.get(key) ?? []), invoice]);
  }
  for (const [key, group] of groups) {
    const first = group[0];
    const vendor = first ? findVendor(vendors, first) : undefined;
    const count = (decision: string): number =>
      group.filter((invoice) => decisionLabel(invoice) === decision).length;
    const name = vendor?.name ?? first?.fields?.vendorName ?? 'Vendor not read';
    const rows: BoxRow[] = [
      {
        kind: 'kv',
        label: 'Vendor record',
        value: vendor ? 'Approved vendor on file' : 'Not an approved vendor',
        colour: vendor ? DECISION_COLOUR.APPROVE : DECISION_COLOUR.HOLD,
      },
      { kind: 'kv', label: 'GSTIN', value: vendor?.gstin ?? first?.fields?.gstin ?? 'Not stated' },
      {
        kind: 'kv',
        label: 'Contact on file',
        value: vendor ? `${vendor.email}, ${vendor.phone}` : 'None, no vendor record matches',
      },
      {
        kind: 'kv',
        label: 'Outcomes',
        value: `Approve ${count('APPROVE')}, Hold ${count('HOLD')}, Reject ${count('REJECT')}, Correction ${count('CORRECTION')}`,
      },
      { kind: 'kv', label: 'Invoiced total', value: totalsText(group) },
      {
        kind: 'kv',
        label: 'Invoices',
        value: group
          .map(
            (invoice) =>
              `${invoice.fields?.invoiceNumber ?? invoice.fileName} (${decisionLabel(invoice)})`,
          )
          .join(', '),
      },
    ];
    drawBox(layout, {
      title: name,
      tag: {
        text: `${group.length} ${group.length === 1 ? 'invoice' : 'invoices'}`,
        colour: MUTED,
      },
      rows,
    });
    void key;
  }
}

/**
 * Writes the invoice register: one table row per invoice inside one box.
 */
function writeRegister(layout: Layout, invoices: Invoice[]): void {
  sectionHeading(layout, '5. Invoice register');
  const header: BoxRow = {
    kind: 'cells',
    columns: REGISTER,
    cells: REGISTER.map((column) => column.label),
    header: true,
  };
  const rows: BoxRow[] = [header];
  for (const [index, invoice] of invoices.entries()) {
    rows.push({
      kind: 'cells',
      columns: REGISTER,
      cells: [
        String(index + 1),
        invoice.fileName,
        invoice.fields?.invoiceNumber ?? '-',
        invoice.fields?.vendorName ?? '-',
        money(invoice.fields?.total ?? null, invoice.fields?.currency ?? null),
        decisionLabel(invoice),
      ],
      header: false,
    });
  }
  drawBox(layout, { rows, repeat: header });
}

/**
 * Writes one box per invoice with its facts, outcome, reason, next action, checks and reviews.
 */
function writeDetails(layout: Layout, invoices: Invoice[]): void {
  sectionHeading(layout, '6. Invoice details');
  for (const [index, invoice] of invoices.entries()) {
    const fields = invoice.fields;
    const failed = invoice.checks.filter((item) => item.status === 'FAIL');
    const skipped = invoice.checks.filter((item) => item.status === 'SKIPPED');
    const passed = invoice.checks.filter((item) => item.status === 'PASS');
    const label = decisionLabel(invoice);
    const rows: BoxRow[] = [
      { kind: 'kv', label: 'Invoice number', value: fields?.invoiceNumber ?? '-' },
      { kind: 'kv', label: 'Invoice date', value: fields?.invoiceDate ?? '-' },
      { kind: 'kv', label: 'Vendor', value: fields?.vendorName ?? '-' },
      { kind: 'kv', label: 'PO number', value: fields?.poNumber ?? '-' },
      {
        kind: 'kv',
        label: 'Amounts',
        value: `Subtotal ${money(fields?.subtotal ?? null, fields?.currency ?? null)}, tax ${money(fields?.tax ?? null, fields?.currency ?? null)}, total ${money(fields?.total ?? null, fields?.currency ?? null)}`,
      },
      {
        kind: 'kv',
        label: 'Read from',
        value: `${invoice.extractionSource === 'SAVED' ? 'Saved extraction' : 'AI extraction'}, ${
          invoice.hasTextLayer === false ? 'scanned document' : 'text document'
        }`,
      },
      {
        kind: 'kv',
        label: 'Checks',
        value: `${passed.length} passed, ${failed.length} failed, ${skipped.length} skipped`,
      },
      { kind: 'kv', label: 'Reason', value: invoice.reason ?? 'Not stated' },
      { kind: 'kv', label: 'Next action', value: invoice.nextAction ?? 'Not stated' },
    ];
    for (const [position, check] of failed.entries()) {
      rows.push({
        kind: 'kv',
        label: position === 0 ? 'Failed checks' : '',
        value: `${check.code}: ${check.message}`,
        colour: DECISION_COLOUR.REJECT,
      });
    }
    for (const [position, check] of skipped.entries()) {
      rows.push({
        kind: 'kv',
        label: position === 0 ? 'Skipped checks' : '',
        value: `${check.code}: ${check.message}`,
      });
    }
    for (const [position, review] of invoice.reviews.entries()) {
      rows.push({
        kind: 'kv',
        label: position === 0 ? 'Reviewer decisions' : '',
        value: `${review.action} by ${review.reviewerName}: ${review.note}`,
      });
    }
    drawBox(layout, {
      title: `${index + 1}. ${invoice.fileName}`,
      tag: { text: label, colour: DECISION_COLOUR[label] ?? MUTED },
      rows,
    });
  }
}

/**
 * Adds the running header and the footer with the brand line and page number to every page.
 */
function addHeadersAndFooters(layout: Layout): void {
  const pages = layout.doc.getPages();
  for (const [index, page] of pages.entries()) {
    if (index > 0) {
      page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 6, width: PAGE_WIDTH, height: 6, color: ACCENT });
      page.drawText('Invoice Processing', {
        x: MARGIN,
        y: PAGE_HEIGHT - 30,
        size: 8,
        font: layout.bold,
        color: MUTED,
      });
      page.drawText('Invoice batch report', {
        x: PAGE_WIDTH - MARGIN - layout.regular.widthOfTextAtSize('Invoice batch report', 8),
        y: PAGE_HEIGHT - 30,
        size: 8,
        font: layout.regular,
        color: MUTED,
      });
      page.drawLine({
        start: { x: MARGIN, y: PAGE_HEIGHT - 36 },
        end: { x: PAGE_WIDTH - MARGIN, y: PAGE_HEIGHT - 36 },
        thickness: 0.6,
        color: RULE,
      });
    }
    page.drawLine({
      start: { x: MARGIN, y: 38 },
      end: { x: PAGE_WIDTH - MARGIN, y: 38 },
      thickness: 0.6,
      color: RULE,
    });
    page.drawText('Invoice Processing  -  built for Zamp AI', {
      x: MARGIN,
      y: 24,
      size: 8,
      font: layout.regular,
      color: MUTED,
    });
    const label = `Page ${index + 1} of ${pages.length}`;
    page.drawText(label, {
      x: PAGE_WIDTH - MARGIN - layout.regular.widthOfTextAtSize(label, 8),
      y: 24,
      size: 8,
      font: layout.regular,
      color: MUTED,
    });
  }
}

/**
 * Builds a safe download name for a batch report, using the run name when one was entered.
 */
export function reportFileName(batch: BatchDetail): string {
  const base = (batch.name ?? '')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base === '' ? `batch-report-${batch.id.slice(0, 8)}.pdf` : `${base}-report.pdf`;
}

/**
 * Builds the PDF report for one batch: title band, figures, run details, summary, findings, vendor records, register, invoice details and findings charts.
 */
export async function buildBatchReport(batch: BatchDetail, vendors: Vendor[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const layout: Layout = {
    doc,
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    page: doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]),
    y: PAGE_HEIGHT,
  };
  writeBand(layout, batch);
  writeFigures(layout, batch.invoices);
  writeRunDetails(layout, batch);
  writeSummary(layout, batch.invoices);
  writeFindings(layout, batch.invoices);
  writeVendors(layout, batch.invoices, vendors);
  writeRegister(layout, batch.invoices);
  writeDetails(layout, batch.invoices);
  writeCharts(layout, batch.invoices);
  addHeadersAndFooters(layout);
  return doc.save();
}
