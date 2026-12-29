import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { formatRupeeAmount } from '../src/utils/money';
import {
  buildInvoiceFields,
  lineItemAmountPaise,
  printedDate,
  type SampleInvoiceSpec,
} from './sample-defs';

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 50;

type Color = ReturnType<typeof rgb>;
type Align = 'left' | 'center' | 'right';

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

interface TotalRow {
  label: string;
  amountPaise: number;
}

/**
 * Draws one line of text measured from the top of the page.
 */
function draw(
  page: PDFPage,
  text: string,
  x: number,
  yFromTop: number,
  font: PDFFont,
  size: number,
  color: Color = rgb(0.1, 0.1, 0.1),
  align: Align = 'left',
): void {
  const width = font.widthOfTextAtSize(text, size);
  const xPos = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x;
  const yPos = page.getHeight() - yFromTop;
  page.drawText(text, { x: xPos, y: yPos, size, font, color });
}

/**
 * Draws a thin horizontal rule at a position measured from the top of the page.
 */
function rule(
  page: PDFPage,
  yFromTop: number,
  xStart: number,
  xEnd: number,
  thickness = 0.8,
  color: Color = rgb(0.35, 0.35, 0.35),
): void {
  page.drawLine({
    start: { x: xStart, y: page.getHeight() - yFromTop },
    end: { x: xEnd, y: page.getHeight() - yFromTop },
    thickness,
    color,
  });
}

/**
 * Draws a stroked rectangle measured from the top of the page.
 */
function box(
  page: PDFPage,
  x: number,
  yFromTop: number,
  width: number,
  height: number,
  color: Color = rgb(0.25, 0.25, 0.25),
  thickness = 0.8,
): void {
  page.drawRectangle({
    x,
    y: page.getHeight() - yFromTop - height,
    width,
    height,
    borderColor: color,
    borderWidth: thickness,
  });
}

/**
 * Draws a filled rectangle measured from the top of the page.
 */
function fillBox(
  page: PDFPage,
  x: number,
  yFromTop: number,
  width: number,
  height: number,
  color: Color,
): void {
  page.drawRectangle({
    x,
    y: page.getHeight() - yFromTop - height,
    width,
    height,
    color,
  });
}

/**
 * Lists the totals rows to print under the line items.
 */
function totalRows(spec: SampleInvoiceSpec): TotalRow[] {
  const fields = buildInvoiceFields(spec);
  const rows: TotalRow[] = [{ label: 'Subtotal', amountPaise: fields.subtotal ?? 0 }];
  if (fields.delivery !== null) {
    rows.push({ label: 'Delivery', amountPaise: fields.delivery });
  }
  if (fields.packing !== null) {
    rows.push({ label: 'Packing', amountPaise: fields.packing });
  }
  if (fields.otherCharges !== null) {
    rows.push({ label: 'Other charges', amountPaise: fields.otherCharges });
  }
  if (fields.discount !== null) {
    rows.push({ label: 'Discount', amountPaise: -fields.discount });
  }
  rows.push({ label: 'GST', amountPaise: fields.tax ?? 0 });
  return rows;
}

/**
 * Draws the right-aligned totals block and returns the y position below it.
 */
function drawTotals(
  page: PDFPage,
  fonts: Fonts,
  spec: SampleInvoiceSpec,
  startY: number,
  labelRightX: number,
  amountRightX: number,
): number {
  let y = startY;
  for (const row of totalRows(spec)) {
    draw(page, row.label, labelRightX, y, fonts.regular, 10, rgb(0.1, 0.1, 0.1), 'right');
    draw(
      page,
      formatRupeeAmount(row.amountPaise),
      amountRightX,
      y,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    y += 18;
  }
  rule(page, y - 12, labelRightX - 130, amountRightX);
  draw(page, 'Total', labelRightX, y + 6, fonts.bold, 12, rgb(0, 0, 0), 'right');
  draw(
    page,
    `Rs ${formatRupeeAmount(spec.totalPaise)}`,
    amountRightX,
    y + 6,
    fonts.bold,
    12,
    rgb(0, 0, 0),
    'right',
  );
  return y + 30;
}

/**
 * Draws bank details and footer text shared by text layouts.
 */
function drawFooterBlocks(
  page: PDFPage,
  fonts: Fonts,
  spec: SampleInvoiceSpec,
  bankY: number,
  showHeading: boolean,
): void {
  let y = bankY;
  if (showHeading) {
    draw(page, 'Bank Details', MARGIN, y, fonts.bold, 10);
    y += 16;
  }
  if (spec.bankAccount !== null) {
    draw(page, `Bank Account: ${spec.bankAccount}`, MARGIN, y, fonts.regular, 9);
    y += 14;
  }
  if (spec.ifsc !== null) {
    draw(page, `IFSC: ${spec.ifsc}`, MARGIN, y, fonts.regular, 9);
    y += 14;
  }
  const footerY = PAGE_HEIGHT - 48;
  draw(page, 'All amounts in INR.', MARGIN, footerY, fonts.regular, 8);
  if (spec.note) {
    draw(
      page,
      spec.note,
      PAGE_WIDTH - MARGIN,
      footerY,
      fonts.regular,
      8,
      rgb(0.3, 0.3, 0.3),
      'right',
    );
  }
}

/**
 * Renders the classic layout used for most bundled samples.
 */
function renderClassic(page: PDFPage, fonts: Fonts, spec: SampleInvoiceSpec): void {
  draw(page, spec.vendorName, MARGIN, 62, fonts.bold, 16);
  spec.addressLines.forEach((line, index) => {
    draw(page, line, MARGIN, 80 + index * 13, fonts.regular, 9);
  });
  if (spec.gstin !== null) {
    draw(
      page,
      `GSTIN: ${spec.gstin}`,
      MARGIN,
      80 + spec.addressLines.length * 13,
      fonts.regular,
      9,
    );
  }

  const rightX = PAGE_WIDTH - MARGIN;
  draw(page, spec.title, rightX, 62, fonts.bold, 18, rgb(0.05, 0.25, 0.4), 'right');
  let metaY = 86;
  if (spec.invoiceNumber !== null) {
    draw(
      page,
      `Invoice No: ${spec.invoiceNumber}`,
      rightX,
      metaY,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    metaY += 15;
  }
  draw(
    page,
    `Invoice Date: ${printedDate(spec.invoiceDate)}`,
    rightX,
    metaY,
    fonts.regular,
    10,
    rgb(0.1, 0.1, 0.1),
    'right',
  );
  metaY += 15;
  if (spec.poNumber !== null) {
    draw(
      page,
      `PO Number: ${spec.poNumber}`,
      rightX,
      metaY,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
  }
  rule(page, 142, MARGIN, rightX, 1.2, rgb(0.05, 0.25, 0.4));

  draw(page, 'Line Items', MARGIN, 170, fonts.bold, 11);
  draw(page, 'Description', MARGIN, 195, fonts.bold, 9, rgb(0.3, 0.3, 0.3));
  draw(page, 'Qty', 350, 195, fonts.bold, 9, rgb(0.3, 0.3, 0.3), 'right');
  draw(page, 'Unit Rate', 445, 195, fonts.bold, 9, rgb(0.3, 0.3, 0.3), 'right');
  draw(page, 'Amount', rightX, 195, fonts.bold, 9, rgb(0.3, 0.3, 0.3), 'right');
  rule(page, 202, MARGIN, rightX, 0.6, rgb(0.7, 0.7, 0.7));

  let y = 222;
  for (const item of spec.items) {
    draw(page, item.description, MARGIN, y, fonts.regular, 10);
    draw(page, String(item.quantity), 350, y, fonts.regular, 10, rgb(0.1, 0.1, 0.1), 'right');
    draw(
      page,
      formatRupeeAmount(item.unitRatePaise),
      445,
      y,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    draw(
      page,
      formatRupeeAmount(lineItemAmountPaise(item)),
      rightX,
      y,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    y += 22;
  }

  const totalsBottom = drawTotals(page, fonts, spec, y + 20, 455, rightX);
  drawFooterBlocks(page, fonts, spec, Math.max(totalsBottom + 30, 560), true);
}

/**
 * Renders a fully bordered grid layout with a shaded header.
 */
function renderGrid(page: PDFPage, fonts: Fonts, spec: SampleInvoiceSpec): void {
  draw(page, spec.vendorName, MARGIN, 58, fonts.bold, 17);
  spec.addressLines.forEach((line, index) => {
    draw(page, line, MARGIN, 76 + index * 12, fonts.regular, 9);
  });
  if (spec.gstin !== null) {
    draw(
      page,
      `GSTIN: ${spec.gstin}`,
      MARGIN,
      76 + spec.addressLines.length * 12,
      fonts.regular,
      9,
    );
  }
  draw(page, spec.title, PAGE_WIDTH - MARGIN, 58, fonts.bold, 18, rgb(0, 0, 0), 'right');

  const metaLeft = MARGIN;
  const metaRight = PAGE_WIDTH - MARGIN;
  const metaTop = 128;
  const metaHeight = 44;
  fillBox(page, metaLeft, metaTop, metaRight - metaLeft, metaHeight, rgb(0.93, 0.94, 0.95));
  box(page, metaLeft, metaTop, metaRight - metaLeft, metaHeight);
  const metaCells: Array<[string, string]> = [];
  if (spec.invoiceNumber !== null) {
    metaCells.push(['Invoice No', spec.invoiceNumber]);
  }
  metaCells.push(['Invoice Date', printedDate(spec.invoiceDate)]);
  if (spec.poNumber !== null) {
    metaCells.push(['PO Number', spec.poNumber]);
  }
  metaCells.push(['Currency', 'INR']);
  const cellWidth = (metaRight - metaLeft) / Math.max(metaCells.length, 1);
  metaCells.forEach(([label, value], index) => {
    const x = metaLeft + index * cellWidth + 8;
    if (index > 0) {
      page.drawLine({
        start: { x: metaLeft + index * cellWidth, y: page.getHeight() - metaTop },
        end: { x: metaLeft + index * cellWidth, y: page.getHeight() - metaTop - metaHeight },
        thickness: 0.5,
        color: rgb(0.6, 0.6, 0.6),
      });
    }
    draw(page, label.toUpperCase(), x, metaTop + 16, fonts.bold, 7, rgb(0.35, 0.35, 0.35));
    draw(page, value, x, metaTop + 34, fonts.regular, 10);
  });

  const tableTop = 198;
  const colX = [MARGIN, 300, 370, 455, metaRight];
  const rowHeight = 24;
  fillBox(page, colX[0] ?? MARGIN, tableTop, metaRight - MARGIN, rowHeight, rgb(0.12, 0.3, 0.42));
  const headers = ['Description', 'Qty', 'Unit Rate', 'Amount'];
  headers.forEach((header, index) => {
    const start = colX[index] ?? MARGIN;
    const end = colX[index + 1] ?? metaRight;
    const align: Align = index === 0 ? 'left' : 'right';
    const x = index === 0 ? start + 8 : end - 8;
    draw(page, header, x, tableTop + 16, fonts.bold, 9, rgb(1, 1, 1), align);
  });

  let rowTop = tableTop + rowHeight;
  for (const item of spec.items) {
    box(page, MARGIN, rowTop, metaRight - MARGIN, rowHeight, rgb(0.45, 0.45, 0.45), 0.6);
    for (let index = 1; index < colX.length - 1; index += 1) {
      const x = colX[index] ?? MARGIN;
      page.drawLine({
        start: { x, y: page.getHeight() - rowTop },
        end: { x, y: page.getHeight() - rowTop - rowHeight },
        thickness: 0.5,
        color: rgb(0.6, 0.6, 0.6),
      });
    }
    draw(page, item.description, MARGIN + 8, rowTop + 16, fonts.regular, 9.5);
    draw(
      page,
      String(item.quantity),
      (colX[2] ?? 370) - 8,
      rowTop + 16,
      fonts.regular,
      9.5,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    draw(
      page,
      formatRupeeAmount(item.unitRatePaise),
      (colX[3] ?? 455) - 8,
      rowTop + 16,
      fonts.regular,
      9.5,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    draw(
      page,
      formatRupeeAmount(lineItemAmountPaise(item)),
      metaRight - 8,
      rowTop + 16,
      fonts.regular,
      9.5,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    rowTop += rowHeight;
  }

  const boxLeft = 330;
  const totalsBoxWidth = metaRight - boxLeft;
  const totalsRowTop = rowTop + 26;
  const rows = totalRows(spec);
  const totalBoxHeight = (rows.length + 1) * 20 + 8;
  box(page, boxLeft, totalsRowTop, totalsBoxWidth, totalBoxHeight, rgb(0.45, 0.45, 0.45), 0.6);
  let y = totalsRowTop + 18;
  for (const row of rows) {
    draw(page, row.label, boxLeft + 10, y, fonts.regular, 9.5);
    draw(
      page,
      formatRupeeAmount(row.amountPaise),
      metaRight - 8,
      y,
      fonts.regular,
      9.5,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    y += 20;
  }
  fillBox(page, boxLeft, y - 12, totalsBoxWidth, 26, rgb(0.9, 0.93, 0.95));
  box(page, boxLeft, totalsRowTop, totalsBoxWidth, totalBoxHeight, rgb(0.45, 0.45, 0.45), 0.6);
  draw(page, 'Total', boxLeft + 10, y + 6, fonts.bold, 11);
  draw(
    page,
    `Rs ${formatRupeeAmount(spec.totalPaise)}`,
    metaRight - 8,
    y + 6,
    fonts.bold,
    11,
    rgb(0, 0, 0),
    'right',
  );

  let bankY = rowTop + 28;
  draw(page, 'Bank Details', MARGIN, bankY, fonts.bold, 10);
  bankY += 16;
  if (spec.bankAccount !== null) {
    draw(page, `Bank Account: ${spec.bankAccount}`, MARGIN, bankY, fonts.regular, 9.5);
    bankY += 14;
  }
  if (spec.ifsc !== null) {
    draw(page, `IFSC: ${spec.ifsc}`, MARGIN, bankY, fonts.regular, 9.5);
  }

  const footerY = PAGE_HEIGHT - 46;
  rule(page, footerY - 12, MARGIN, metaRight, 0.6, rgb(0.7, 0.7, 0.7));
  draw(page, 'All amounts in INR.', MARGIN, footerY, fonts.regular, 8);
  if (spec.note) {
    draw(page, spec.note, metaRight, footerY, fonts.regular, 8, rgb(0.3, 0.3, 0.3), 'right');
  }
}

/**
 * Renders a centered letterhead layout with airy spacing and a tax breakdown line.
 */
function renderCentered(page: PDFPage, fonts: Fonts, spec: SampleInvoiceSpec): void {
  const centerX = PAGE_WIDTH / 2;
  draw(page, spec.vendorName, centerX, 82, fonts.bold, 21, rgb(0.12, 0.2, 0.15), 'center');
  spec.addressLines.forEach((line, index) => {
    draw(page, line, centerX, 102 + index * 13, fonts.regular, 9, rgb(0.3, 0.3, 0.3), 'center');
  });
  if (spec.gstin !== null) {
    draw(
      page,
      `GSTIN: ${spec.gstin}`,
      centerX,
      102 + spec.addressLines.length * 13,
      fonts.regular,
      9,
      rgb(0.3, 0.3, 0.3),
      'center',
    );
  }
  rule(page, 158, MARGIN, PAGE_WIDTH - MARGIN, 1.5, rgb(0.12, 0.2, 0.15));
  rule(page, 162, MARGIN, PAGE_WIDTH - MARGIN, 0.5, rgb(0.12, 0.2, 0.15));
  draw(page, spec.title, centerX, 194, fonts.bold, 15, rgb(0.12, 0.2, 0.15), 'center');

  const metaParts: string[] = [];
  if (spec.invoiceNumber !== null) {
    metaParts.push(`Invoice No: ${spec.invoiceNumber}`);
  }
  metaParts.push(`Invoice Date: ${printedDate(spec.invoiceDate)}`);
  if (spec.poNumber !== null) {
    metaParts.push(`PO Number: ${spec.poNumber}`);
  }
  draw(
    page,
    metaParts.join('     '),
    centerX,
    222,
    fonts.regular,
    10,
    rgb(0.1, 0.1, 0.1),
    'center',
  );

  const left = 70;
  const right = PAGE_WIDTH - 70;
  draw(page, 'Description', left, 262, fonts.bold, 9, rgb(0.3, 0.3, 0.3));
  draw(page, 'Qty', 350, 262, fonts.bold, 9, rgb(0.3, 0.3, 0.3), 'right');
  draw(page, 'Unit Rate', 445, 262, fonts.bold, 9, rgb(0.3, 0.3, 0.3), 'right');
  draw(page, 'Amount', right, 262, fonts.bold, 9, rgb(0.3, 0.3, 0.3), 'right');
  rule(page, 270, left, right, 0.8, rgb(0.4, 0.4, 0.4));

  let y = 294;
  for (const item of spec.items) {
    draw(page, item.description, left, y, fonts.regular, 10);
    draw(page, String(item.quantity), 350, y, fonts.regular, 10, rgb(0.1, 0.1, 0.1), 'right');
    draw(
      page,
      formatRupeeAmount(item.unitRatePaise),
      445,
      y,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    draw(
      page,
      formatRupeeAmount(lineItemAmountPaise(item)),
      right,
      y,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    y += 24;
  }
  rule(page, y - 10, left, right, 0.5, rgb(0.75, 0.75, 0.75));

  if (spec.cgstPaise !== undefined && spec.sgstPaise !== undefined) {
    const breakdown = `CGST: ${formatRupeeAmount(spec.cgstPaise)}    SGST: ${formatRupeeAmount(spec.sgstPaise)}`;
    draw(page, breakdown, left, y + 14, fonts.regular, 9, rgb(0.35, 0.35, 0.35));
  }

  const totalsBottom = drawTotals(page, fonts, spec, y + 22, 450, right);
  const bankY = Math.max(totalsBottom + 34, 600);
  rule(page, bankY - 20, left, right, 0.5, rgb(0.75, 0.75, 0.75));
  if (spec.bankAccount !== null) {
    draw(page, `Bank Account: ${spec.bankAccount}`, left, bankY, fonts.regular, 9.5);
  }
  if (spec.ifsc !== null) {
    draw(page, `IFSC: ${spec.ifsc}`, left + 230, bankY, fonts.regular, 9.5);
  }
  draw(
    page,
    'All amounts in INR.',
    centerX,
    PAGE_HEIGHT - 52,
    fonts.regular,
    8,
    rgb(0.3, 0.3, 0.3),
    'center',
  );
  if (spec.note) {
    draw(
      page,
      spec.note,
      centerX,
      PAGE_HEIGHT - 38,
      fonts.regular,
      8,
      rgb(0.3, 0.3, 0.3),
      'center',
    );
  }
}

/**
 * Renders a serif boxed layout with bordered summary panels.
 */
function renderBoxed(page: PDFPage, fonts: Fonts, spec: SampleInvoiceSpec): void {
  const outer = 34;
  box(page, outer, outer, PAGE_WIDTH - outer * 2, PAGE_HEIGHT - outer * 2, rgb(0.2, 0.2, 0.2), 1.2);

  draw(page, spec.vendorName, 54, 72, fonts.bold, 18);
  spec.addressLines.forEach((line, index) => {
    draw(page, line, 54, 90 + index * 12, fonts.regular, 10, rgb(0.25, 0.25, 0.25));
  });
  if (spec.gstin !== null) {
    draw(
      page,
      `GSTIN: ${spec.gstin}`,
      54,
      90 + spec.addressLines.length * 12,
      fonts.regular,
      10,
      rgb(0.25, 0.25, 0.25),
    );
  }
  const rightX = PAGE_WIDTH - 54;
  draw(page, spec.title, rightX, 72, fonts.bold, 17, rgb(0.35, 0.12, 0.12), 'right');
  let metaY = 94;
  if (spec.invoiceNumber !== null) {
    draw(
      page,
      `Invoice No: ${spec.invoiceNumber}`,
      rightX,
      metaY,
      fonts.regular,
      10,
      rgb(0.15, 0.15, 0.15),
      'right',
    );
    metaY += 14;
  }
  draw(
    page,
    `Invoice Date: ${printedDate(spec.invoiceDate)}`,
    rightX,
    metaY,
    fonts.regular,
    10,
    rgb(0.15, 0.15, 0.15),
    'right',
  );
  metaY += 14;
  if (spec.poNumber !== null) {
    draw(
      page,
      `PO Number: ${spec.poNumber}`,
      rightX,
      metaY,
      fonts.regular,
      10,
      rgb(0.15, 0.15, 0.15),
      'right',
    );
  }
  rule(page, 152, 54, rightX, 1, rgb(0.3, 0.3, 0.3));

  const tableLeft = 54;
  const tableWidth = rightX - 54;
  const tableTop = 170;
  const headerHeight = 24;
  fillBox(page, tableLeft, tableTop, tableWidth, headerHeight, rgb(0.93, 0.9, 0.86));
  box(page, tableLeft, tableTop, tableWidth, headerHeight, rgb(0.35, 0.3, 0.25), 0.8);
  draw(page, 'Description', tableLeft + 10, tableTop + 16, fonts.bold, 9.5);
  draw(page, 'Qty', 360, tableTop + 16, fonts.bold, 9.5, rgb(0.1, 0.1, 0.1), 'right');
  draw(page, 'Unit Rate', 450, tableTop + 16, fonts.bold, 9.5, rgb(0.1, 0.1, 0.1), 'right');
  draw(page, 'Amount', rightX - 10, tableTop + 16, fonts.bold, 9.5, rgb(0.1, 0.1, 0.1), 'right');

  let rowTop = tableTop + headerHeight;
  const rowHeight = 23;
  for (const item of spec.items) {
    box(page, tableLeft, rowTop, tableWidth, rowHeight, rgb(0.6, 0.55, 0.5), 0.5);
    draw(page, item.description, tableLeft + 10, rowTop + 15, fonts.regular, 10);
    draw(
      page,
      String(item.quantity),
      360,
      rowTop + 15,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    draw(
      page,
      formatRupeeAmount(item.unitRatePaise),
      450,
      rowTop + 15,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    draw(
      page,
      formatRupeeAmount(lineItemAmountPaise(item)),
      rightX - 10,
      rowTop + 15,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    rowTop += rowHeight;
  }

  const panelTop = rowTop + 26;
  const totalsLeft = 330;
  const totalsWidth = rightX - totalsLeft;
  const rows = totalRows(spec);
  const totalsHeight = (rows.length + 1) * 20 + 12;
  box(page, totalsLeft, panelTop, totalsWidth, totalsHeight, rgb(0.35, 0.3, 0.25), 0.8);
  let y = panelTop + 20;
  for (const row of rows) {
    draw(page, row.label, totalsLeft + 10, y, fonts.regular, 10, rgb(0.2, 0.2, 0.2));
    draw(
      page,
      formatRupeeAmount(row.amountPaise),
      rightX - 10,
      y,
      fonts.regular,
      10,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    y += 20;
  }
  fillBox(page, totalsLeft + 0.8, y - 13, totalsWidth - 1.6, 26, rgb(0.93, 0.9, 0.86));
  draw(page, 'Total', totalsLeft + 10, y + 5, fonts.bold, 11.5);
  draw(
    page,
    `Rs ${formatRupeeAmount(spec.totalPaise)}`,
    rightX - 10,
    y + 5,
    fonts.bold,
    11.5,
    rgb(0, 0, 0),
    'right',
  );

  const bankLeft = 54;
  const bankWidth = totalsLeft - bankLeft - 16;
  const bankHeight = 72;
  box(page, bankLeft, panelTop, bankWidth, bankHeight, rgb(0.35, 0.3, 0.25), 0.8);
  draw(page, 'Bank Details', bankLeft + 10, panelTop + 20, fonts.bold, 10);
  if (spec.bankAccount !== null) {
    draw(
      page,
      `Bank Account: ${spec.bankAccount}`,
      bankLeft + 10,
      panelTop + 38,
      fonts.regular,
      9.5,
    );
  }
  if (spec.ifsc !== null) {
    draw(page, `IFSC: ${spec.ifsc}`, bankLeft + 10, panelTop + 54, fonts.regular, 9.5);
  }

  const footerY = PAGE_HEIGHT - 58;
  rule(page, footerY - 14, 54, rightX, 0.6, rgb(0.5, 0.45, 0.4));
  draw(page, 'All amounts in INR.', 54, footerY, fonts.regular, 8, rgb(0.3, 0.3, 0.3));
  if (spec.note) {
    draw(page, spec.note, rightX, footerY, fonts.regular, 8, rgb(0.3, 0.3, 0.3), 'right');
  }
}

/**
 * Renders a compact monospaced layout with dashed separators.
 */
function renderCompact(page: PDFPage, fonts: Fonts, spec: SampleInvoiceSpec): void {
  const left = 44;
  const right = PAGE_WIDTH - 44;
  draw(page, spec.title, left, 58, fonts.bold, 18);
  draw(page, spec.vendorName, left, 82, fonts.bold, 11);
  let vendorY = 98;
  for (const line of spec.addressLines) {
    draw(page, line, left, vendorY, fonts.regular, 8.5, rgb(0.25, 0.25, 0.25));
    vendorY += 12;
  }
  if (spec.gstin !== null) {
    draw(page, `GSTIN: ${spec.gstin}`, left, vendorY, fonts.regular, 8.5, rgb(0.25, 0.25, 0.25));
  }

  let metaY = 82;
  if (spec.invoiceNumber !== null) {
    draw(
      page,
      `INV NO: ${spec.invoiceNumber}`,
      right,
      metaY,
      fonts.regular,
      9,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    metaY += 14;
  }
  draw(
    page,
    `DATE  : ${printedDate(spec.invoiceDate)}`,
    right,
    metaY,
    fonts.regular,
    9,
    rgb(0.1, 0.1, 0.1),
    'right',
  );
  metaY += 14;
  if (spec.poNumber !== null) {
    draw(
      page,
      `PO    : ${spec.poNumber}`,
      right,
      metaY,
      fonts.regular,
      9,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
  }

  const divider = '-'.repeat(80);
  draw(page, divider, left, 154, fonts.regular, 8, rgb(0.45, 0.45, 0.45));
  draw(page, 'DESCRIPTION', left, 176, fonts.bold, 9);
  draw(page, 'QTY', 345, 176, fonts.bold, 9, rgb(0.1, 0.1, 0.1), 'right');
  draw(page, 'RATE', 445, 176, fonts.bold, 9, rgb(0.1, 0.1, 0.1), 'right');
  draw(page, 'AMOUNT', right, 176, fonts.bold, 9, rgb(0.1, 0.1, 0.1), 'right');
  draw(page, divider, left, 186, fonts.regular, 8, rgb(0.45, 0.45, 0.45));

  let y = 208;
  for (const item of spec.items) {
    draw(page, item.description.toUpperCase(), left, y, fonts.regular, 9.5);
    draw(page, String(item.quantity), 345, y, fonts.regular, 9.5, rgb(0.1, 0.1, 0.1), 'right');
    draw(
      page,
      formatRupeeAmount(item.unitRatePaise),
      445,
      y,
      fonts.regular,
      9.5,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    draw(
      page,
      formatRupeeAmount(lineItemAmountPaise(item)),
      right,
      y,
      fonts.regular,
      9.5,
      rgb(0.1, 0.1, 0.1),
      'right',
    );
    y += 20;
  }
  draw(page, divider, left, y - 6, fonts.regular, 8, rgb(0.45, 0.45, 0.45));

  const totalsBottom = drawTotals(page, fonts, spec, y + 18, 445, right);
  draw(page, divider, left, totalsBottom - 8, fonts.regular, 8, rgb(0.45, 0.45, 0.45));

  let bankY = totalsBottom + 18;
  if (spec.bankAccount !== null) {
    draw(page, `BANK A/C: ${spec.bankAccount}`, left, bankY, fonts.regular, 9);
    bankY += 14;
  }
  if (spec.ifsc !== null) {
    draw(page, `IFSC    : ${spec.ifsc}`, left, bankY, fonts.regular, 9);
  }
  draw(page, 'All amounts in INR.', left, PAGE_HEIGHT - 48, fonts.regular, 8, rgb(0.3, 0.3, 0.3));
  if (spec.note) {
    draw(page, spec.note, right, PAGE_HEIGHT - 48, fonts.regular, 8, rgb(0.3, 0.3, 0.3), 'right');
  }
}

/**
 * Paints an image-only invoice page on a canvas for the scan sample.
 */
function renderScanImage(spec: SampleInvoiceSpec): Buffer {
  const canvas = createCanvas(850, 1100);
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, 850, 1100);
  context.fillStyle = '#1a1a1a';

  context.font = 'bold 34px sans-serif';
  context.fillText(spec.title, 60, 78);
  context.font = 'bold 24px sans-serif';
  context.fillText(spec.vendorName, 60, 128);
  context.font = '18px sans-serif';
  let y = 158;
  for (const line of spec.addressLines) {
    context.fillText(line, 60, y);
    y += 24;
  }
  if (spec.gstin !== null) {
    context.fillText(`GSTIN: ${spec.gstin}`, 60, y);
    y += 24;
  }
  y += 14;
  if (spec.invoiceNumber !== null) {
    context.fillText(`Invoice No: ${spec.invoiceNumber}`, 60, y);
    y += 26;
  }
  context.fillText(`Invoice Date: ${printedDate(spec.invoiceDate)}`, 60, y);
  y += 26;
  if (spec.poNumber !== null) {
    context.fillText(`PO Number: ${spec.poNumber}`, 60, y);
    y += 26;
  }

  context.strokeStyle = '#333333';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(60, y + 8);
  context.lineTo(790, y + 8);
  context.stroke();
  y += 58;

  context.font = 'bold 18px sans-serif';
  context.fillText('Description', 60, y);
  context.fillText('Qty', 480, y);
  context.fillText('Unit Rate', 610, y);
  context.fillText('Amount', 790, y);
  y += 34;

  context.font = '19px sans-serif';
  for (const item of spec.items) {
    context.fillText(item.description, 60, y);
    context.textAlign = 'right';
    context.fillText(String(item.quantity), 525, y);
    context.fillText(formatRupeeAmount(item.unitRatePaise), 675, y);
    context.fillText(formatRupeeAmount(lineItemAmountPaise(item)), 790, y);
    context.textAlign = 'left';
    y += 30;
  }

  y += 24;
  const rows = totalRows(spec);
  for (const row of rows) {
    context.fillText(row.label, 530, y);
    context.textAlign = 'right';
    context.fillText(formatRupeeAmount(row.amountPaise), 790, y);
    context.textAlign = 'left';
    y += 28;
  }
  context.font = 'bold 22px sans-serif';
  context.fillText('Total', 530, y + 6);
  context.textAlign = 'right';
  context.fillText(`Rs ${formatRupeeAmount(spec.totalPaise)}`, 790, y + 6);
  context.textAlign = 'left';

  context.font = 'bold 18px sans-serif';
  let bankY = y + 82;
  context.fillText('Bank Details', 60, bankY);
  bankY += 28;
  context.font = '18px sans-serif';
  if (spec.bankAccount !== null) {
    context.fillText(`Bank Account: ${spec.bankAccount}`, 60, bankY);
    bankY += 24;
  }
  if (spec.ifsc !== null) {
    context.fillText(`IFSC: ${spec.ifsc}`, 60, bankY);
  }
  context.font = '16px sans-serif';
  context.fillText('All amounts in INR.', 60, 1040);
  return canvas.toBuffer('image/jpeg', 82);
}

/**
 * Builds an image-only PDF for the scanned sample.
 */
async function buildScanPdf(spec: SampleInvoiceSpec): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const image = await document.embedJpg(renderScanImage(spec));
  page.drawImage(image, { x: 0, y: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT });
  return document.save();
}

/**
 * Builds the PDF bytes for one sample invoice in its requested layout.
 */
export async function buildInvoicePdf(spec: SampleInvoiceSpec): Promise<Uint8Array> {
  if (spec.layout === 'scan') {
    return buildScanPdf(spec);
  }
  const document = await PDFDocument.create();
  const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let fonts: Fonts;
  if (spec.layout === 'boxed') {
    fonts = {
      regular: await document.embedFont(StandardFonts.TimesRoman),
      bold: await document.embedFont(StandardFonts.TimesRomanBold),
    };
  } else if (spec.layout === 'compact') {
    fonts = {
      regular: await document.embedFont(StandardFonts.Courier),
      bold: await document.embedFont(StandardFonts.CourierBold),
    };
  } else {
    fonts = {
      regular: await document.embedFont(StandardFonts.Helvetica),
      bold: await document.embedFont(StandardFonts.HelveticaBold),
    };
  }
  if (spec.layout === 'classic') {
    renderClassic(page, fonts, spec);
  } else if (spec.layout === 'grid') {
    renderGrid(page, fonts, spec);
  } else if (spec.layout === 'centered') {
    renderCentered(page, fonts, spec);
  } else if (spec.layout === 'boxed') {
    renderBoxed(page, fonts, spec);
  } else {
    renderCompact(page, fonts, spec);
  }
  return document.save();
}
