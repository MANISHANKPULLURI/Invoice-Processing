import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Invoice } from '../schemas/workflow.schema';
import { formatRupeeAmount } from '../utils/money';
import type { BatchDetail } from './batch.service';

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BODY_SIZE = 9;
const LINE_HEIGHT = 12;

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
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

/**
 * Formats paise as a rupee amount for the report.
 */
function money(paise: number | null): string {
  return paise === null ? '-' : `Rs ${formatRupeeAmount(paise)}`;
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
  if (layout.y - needed < MARGIN + 20) {
    layout.page = layout.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    layout.y = PAGE_HEIGHT - MARGIN;
  }
}

/**
 * Writes wrapped text at the left margin and moves down.
 */
function writeLines(
  layout: Layout,
  text: string,
  options: { bold?: boolean; size?: number; indent?: number } = {},
): void {
  const font = options.bold ? layout.bold : layout.regular;
  const size = options.size ?? BODY_SIZE;
  const indent = options.indent ?? 0;
  for (const line of wrap(text, font, size, CONTENT_WIDTH - indent)) {
    ensureSpace(layout, LINE_HEIGHT);
    layout.page.drawText(line, {
      x: MARGIN + indent,
      y: layout.y,
      size,
      font,
      color: rgb(0, 0, 0),
    });
    layout.y -= size + 3;
  }
}

/**
 * Adds vertical space.
 */
function gap(layout: Layout, points: number): void {
  layout.y -= points;
}

const COLUMNS = [
  { label: 'No', x: 0, width: 22 },
  { label: 'File', x: 22, width: 130 },
  { label: 'Invoice no', x: 152, width: 85 },
  { label: 'Vendor', x: 237, width: 130 },
  { label: 'Total', x: 367, width: 80 },
  { label: 'Decision', x: 447, width: 68 },
];

/**
 * Draws one table row from cell texts.
 */
function drawRow(layout: Layout, cells: string[], bold: boolean): void {
  ensureSpace(layout, LINE_HEIGHT + 4);
  const font = bold ? layout.bold : layout.regular;
  for (const [index, column] of COLUMNS.entries()) {
    layout.page.drawText(fit(cells[index] ?? '', font, BODY_SIZE, column.width - 4), {
      x: MARGIN + column.x,
      y: layout.y,
      size: BODY_SIZE,
      font,
      color: rgb(0, 0, 0),
    });
  }
  layout.y -= LINE_HEIGHT + 2;
}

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
 * Writes the summary block with counts and amounts.
 */
function writeSummary(layout: Layout, invoices: Invoice[]): void {
  const count = (decision: string): number =>
    invoices.filter((invoice) => decisionLabel(invoice) === decision).length;
  const sum = (decision: string): number =>
    invoices
      .filter((invoice) => decisionLabel(invoice) === decision)
      .reduce((total, invoice) => total + (invoice.fields?.total ?? 0), 0);
  writeLines(layout, 'Summary', { bold: true, size: 12 });
  gap(layout, 2);
  writeLines(layout, `Invoices: ${invoices.length}`);
  writeLines(layout, `Approve: ${count('APPROVE')} (${money(sum('APPROVE'))})`);
  writeLines(layout, `Hold: ${count('HOLD')} (${money(sum('HOLD'))})`);
  writeLines(layout, `Reject: ${count('REJECT')} (${money(sum('REJECT'))})`);
  writeLines(layout, `Correction requested: ${count('CORRECTION')}`);
  writeLines(layout, `Still processing: ${count('PENDING')}`);
}

/**
 * Writes the reason, next step and failed checks of one held or rejected invoice.
 */
function writeDetail(layout: Layout, invoice: Invoice, number: number): void {
  gap(layout, 6);
  writeLines(layout, `${number}. ${invoice.fileName} - ${decisionLabel(invoice)}`, { bold: true });
  writeLines(layout, `Reason: ${invoice.reason ?? 'Not stated'}`, { indent: 10 });
  writeLines(layout, `Next step: ${invoice.nextAction ?? 'Not stated'}`, { indent: 10 });
  for (const check of invoice.checks.filter((item) => item.status === 'FAIL')) {
    writeLines(layout, `- ${check.code}: ${check.message}`, { indent: 20 });
  }
}

/**
 * Adds a page number footer to every page.
 */
function addFooters(layout: Layout): void {
  const pages = layout.doc.getPages();
  for (const [index, page] of pages.entries()) {
    page.drawText(`Page ${index + 1} of ${pages.length}`, {
      x: PAGE_WIDTH - MARGIN - 60,
      y: 24,
      size: 8,
      font: layout.regular,
      color: rgb(0.4, 0.4, 0.4),
    });
  }
}

/**
 * Builds the PDF report for one batch: summary, one row per invoice, and details for holds and rejects.
 */
export async function buildBatchReport(batch: BatchDetail): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const layout: Layout = {
    doc,
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    page: doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]),
    y: PAGE_HEIGHT - MARGIN,
  };

  writeLines(layout, 'Invoice batch report', { bold: true, size: 18 });
  gap(layout, 4);
  writeLines(layout, `Run: ${batch.id}`);
  writeLines(layout, `Submitted by: ${batch.submitterName} (${batch.submitterEmail})`);
  writeLines(layout, `Uploaded: ${batch.createdAt}`);
  writeLines(layout, `Report created: ${new Date().toISOString()}`);
  gap(layout, 10);
  writeSummary(layout, batch.invoices);

  gap(layout, 12);
  writeLines(layout, 'All invoices', { bold: true, size: 12 });
  gap(layout, 4);
  drawRow(
    layout,
    COLUMNS.map((column) => column.label),
    true,
  );
  for (const [index, invoice] of batch.invoices.entries()) {
    drawRow(
      layout,
      [
        String(index + 1),
        invoice.fileName,
        invoice.fields?.invoiceNumber ?? '-',
        invoice.fields?.vendorName ?? '-',
        money(invoice.fields?.total ?? null),
        decisionLabel(invoice),
      ],
      false,
    );
  }

  const attention = batch.invoices.filter((invoice) =>
    ['HOLD', 'REJECT'].includes(decisionLabel(invoice)),
  );
  if (attention.length > 0) {
    gap(layout, 12);
    writeLines(layout, 'Held and rejected invoices', { bold: true, size: 12 });
    for (const [index, invoice] of attention.entries()) {
      writeDetail(layout, invoice, index + 1);
    }
  }

  addFooters(layout);
  return doc.save();
}
