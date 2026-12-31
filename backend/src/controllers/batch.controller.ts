import type { Request, Response } from 'express';
import type { AppContext } from '../interfaces/app-context';
import { uploadFieldsSchema } from '../schemas/request.schema';
import { buildBatchReport, reportFileName } from '../services/report.service';
import {
  createUploadedBatch,
  getBatchDetail,
  listBatchSummaries,
  type UploadedFile,
} from '../services/batch.service';
import { parseInput, routeParam } from '../utils/validate';

/**
 * Uploads a batch of PDFs, stores them and queues extraction jobs.
 */
export async function uploadBatchController(
  context: AppContext,
  req: Request,
  res: Response,
): Promise<void> {
  const fields = parseInput(uploadFieldsSchema, req.body as unknown);
  const rawFiles: Express.Multer.File[] = Array.isArray(req.files) ? req.files : [];
  const files: UploadedFile[] = rawFiles.map((file) => ({
    originalname: file.originalname,
    mimetype: file.mimetype,
    buffer: file.buffer,
    size: file.size,
  }));
  const detail = await createUploadedBatch(context, fields, files);
  res.status(201).json({
    batchId: detail.id,
    invoiceIds: detail.invoiceIds,
    invoices: detail.invoices.map((invoice) => ({
      id: invoice.id,
      fileName: invoice.fileName,
      status: invoice.status,
    })),
  });
}

/**
 * Lists past runs newest first with their decision counts.
 */
export async function listBatchesController(
  context: AppContext,
  _req: Request,
  res: Response,
): Promise<void> {
  res.json({ items: await listBatchSummaries(context) });
}

/**
 * Returns a batch with per invoice status, stage events and progress.
 */
export async function getBatchController(
  context: AppContext,
  req: Request,
  res: Response,
): Promise<void> {
  const batchId = routeParam(req, 'id');
  const detail = await getBatchDetail(context, batchId);
  res.json(detail);
}

/**
 * Downloads the PDF report for one batch.
 */
export async function downloadBatchReportController(
  context: AppContext,
  req: Request,
  res: Response,
): Promise<void> {
  const detail = await getBatchDetail(context, routeParam(req, 'id'));
  const pdf = await buildBatchReport(detail, await context.repos.vendors.list());
  res.setHeader('Content-Type', 'application/pdf');
  const fileName = reportFileName(detail);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  );
  res.send(Buffer.from(pdf));
}
