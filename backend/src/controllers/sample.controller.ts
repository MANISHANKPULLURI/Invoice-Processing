import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Request, Response } from 'express';
import type { AppContext } from '../interfaces/app-context';
import { runSamplesSchema } from '../schemas/request.schema';
import { createUploadedBatch, type UploadedFile } from '../services/batch.service';
import { HttpError } from '../utils/http-error';
import { parseInput, routeParam } from '../utils/validate';

const SAMPLE_NAME = /^\d{2}-[a-z0-9-]+\.pdf$/;

/**
 * Lists the bundled sample PDF file names.
 */
async function listSampleNames(directory: string): Promise<string[]> {
  const entries = await readdir(directory);
  return entries.filter((name) => SAMPLE_NAME.test(name)).sort();
}

/**
 * Returns the bundled sample PDFs with their sizes.
 */
export async function listSamplesController(
  directory: string,
  _req: Request,
  res: Response,
): Promise<void> {
  const names = await listSampleNames(directory);
  const items = await Promise.all(
    names.map(async (fileName) => ({
      fileName,
      sizeBytes: (await stat(join(directory, fileName))).size,
    })),
  );
  res.json({ items });
}

/**
 * Downloads one bundled sample PDF by file name.
 */
export async function downloadSampleController(
  directory: string,
  req: Request,
  res: Response,
): Promise<void> {
  const fileName = routeParam(req, 'fileName');
  const names = await listSampleNames(directory);
  if (!names.includes(fileName)) {
    throw new HttpError(404, 'Sample not found.');
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.send(await readFile(join(directory, fileName)));
}

/**
 * Starts a run from the first 10 or 20 invoices of the sample batch, read on the server.
 */
export async function runSamplesController(
  context: AppContext,
  batchDirectory: string,
  req: Request,
  res: Response,
): Promise<void> {
  const request = parseInput(runSamplesSchema, req.body as unknown);
  const names = (await listSampleNames(batchDirectory)).slice(0, request.count);
  const files: UploadedFile[] = await Promise.all(
    names.map(async (fileName) => {
      const buffer = await readFile(join(batchDirectory, fileName));
      return { originalname: fileName, mimetype: 'application/pdf', buffer, size: buffer.length };
    }),
  );
  const detail = await createUploadedBatch(
    context,
    { submitterName: request.submitterName, submitterEmail: request.submitterEmail },
    files,
  );
  res.status(201).json({ batchId: detail.id, invoiceIds: detail.invoiceIds });
}
