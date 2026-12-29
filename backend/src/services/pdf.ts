import { extractText, getDocumentProxy, renderPageAsImage } from 'unpdf';

const MAX_TEXT_PAGES = 10;
const MAX_RENDERED_PAGES = 3;
const RENDER_SCALE = 2;

export interface PdfReading {
  hasTextLayer: boolean;
  text: string;
  pageImages: Buffer[];
}

export class PdfReadError extends Error {
  override name = 'PdfReadError';
}

/**
 * Reads the text layer of a PDF and renders page images when there is no text layer.
 */
export async function readPdf(pdf: Buffer): Promise<PdfReading> {
  let pdfProxy: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    pdfProxy = await getDocumentProxy(Uint8Array.from(pdf));
    const pageNumbers = Array.from({ length: MAX_TEXT_PAGES }, (_, index) => index + 1);
    const { totalPages, text } = await extractText(pdfProxy, {
      mergePages: true,
      pages: pageNumbers,
    });
    const trimmed = text.trim();
    if (trimmed !== '') {
      return { hasTextLayer: true, text: trimmed, pageImages: [] };
    }
    const pagesToRender = Array.from(
      { length: Math.min(totalPages, MAX_RENDERED_PAGES) },
      (_, index) => index + 1,
    );
    const images: Buffer[] = [];
    for (const pageNumber of pagesToRender) {
      const rendered = await renderPageAsImage(pdfProxy, pageNumber, {
        canvasImport: () => import('@napi-rs/canvas'),
        scale: RENDER_SCALE,
        format: 'jpeg',
        quality: 0.85,
      });
      images.push(Buffer.from(rendered));
    }
    return { hasTextLayer: false, text: '', pageImages: images };
  } catch (error) {
    if (error instanceof PdfReadError) {
      throw error;
    }
    const detail = error instanceof Error ? error.message : 'unknown error';
    throw new PdfReadError(`Could not read PDF: ${detail}`, { cause: error });
  } finally {
    if (pdfProxy !== null) {
      await pdfProxy.loadingTask.destroy();
    }
  }
}
