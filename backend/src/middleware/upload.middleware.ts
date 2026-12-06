import multer from 'multer';
import { AppError } from '../utils/app-error.js';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB

export const epicUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMPORT_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const allowedMime = [
      'text/csv',
      'application/csv',
      'application/vnd.ms-excel',
      'application/json',
      'text/plain',
    ];
    const ext = file.originalname.toLowerCase();
    const validExt = ext.endsWith('.csv') || ext.endsWith('.json');
    if (validExt || allowedMime.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only .csv and .json library export files are supported.'));
    }
  },
});
