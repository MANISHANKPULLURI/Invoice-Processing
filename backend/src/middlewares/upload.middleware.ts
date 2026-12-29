import multer from 'multer';
import { MAX_PDF_BYTES, MAX_UPLOAD_FILES } from '../services/batch.service';

export const uploadPdfFiles = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_BYTES,
    files: MAX_UPLOAD_FILES,
    fields: 5,
    fieldSize: 2000,
  },
}).array('files', MAX_UPLOAD_FILES);
