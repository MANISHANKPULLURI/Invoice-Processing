import { describe, expect, test } from 'bun:test';
import {
  MAX_BATCH_BYTES,
  MAX_PDF_BYTES,
  MAX_UPLOAD_FILES,
  validateUploadedFiles,
} from '../src/services/batch.service';

/**
 * Builds an uploaded PDF of the given size.
 */
function file(name: string, bytes: number): Parameters<typeof validateUploadedFiles>[0][number] {
  const buffer = Buffer.concat([Buffer.from('%PDF-1.4\n', 'latin1'), Buffer.alloc(bytes - 9, 32)]);
  return { originalname: name, mimetype: 'application/pdf', buffer, size: buffer.length };
}

describe('upload limits', () => {
  test('allows 10 MB per file and 50 MB per batch', () => {
    expect(MAX_PDF_BYTES).toBe(10 * 1024 * 1024);
    expect(MAX_BATCH_BYTES).toBe(50 * 1024 * 1024);
    expect(MAX_UPLOAD_FILES).toBe(50);
  });

  test('accepts a file of exactly 10 MB', () => {
    expect(() => validateUploadedFiles([file('exact.pdf', MAX_PDF_BYTES)])).not.toThrow();
  });

  test('refuses a file one byte over 10 MB and names it', () => {
    expect(() => validateUploadedFiles([file('big.pdf', MAX_PDF_BYTES + 1)])).toThrow(
      'big.pdf is larger than 10 MB.',
    );
  });

  test('refuses a batch over 50 MB even when every file is under 10 MB', () => {
    const nine = 9 * 1024 * 1024;
    const files = Array.from({ length: 6 }, (_, index) => file(`part-${index}.pdf`, nine));

    expect(() => validateUploadedFiles(files)).toThrow('The batch is larger than 50 MB.');
  });

  test('accepts a batch of exactly five full-size files', () => {
    const files = Array.from({ length: 5 }, (_, index) => file(`full-${index}.pdf`, MAX_PDF_BYTES));

    expect(() => validateUploadedFiles(files)).not.toThrow();
  });
});
