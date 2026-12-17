import multer from 'multer';
import { SAFE_SERVABLE_IMAGE_MIME_TYPES } from '../services/imageValidation.js';

export class UploadValidationError extends Error { }

const ALLOWED_IMAGE_MIME_TYPES = SAFE_SERVABLE_IMAGE_MIME_TYPES;

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 3,
    fields: 10,
    parts: 13
  },
  fileFilter: (_req, file, callback) => {
    // SVG is intentionally rejected: browsers execute embedded scripts in
    // <img>-tagged SVGs, so accepting it would enable stored XSS through
    // the publicly served /uploads endpoint.
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      callback(new UploadValidationError('Uploaded photos must be PNG, JPEG, WEBP, GIF, HEIC or BMP image files.'));
      return;
    }
    callback(null, true);
  }
});

export const providerCitizenshipUpload = imageUpload.fields([
  { name: 'citizenship_front', maxCount: 1 },
  { name: 'citizenship_back', maxCount: 1 },
  { name: 'profile_photo', maxCount: 1 }
]);

export const profilePhotoUpload = imageUpload.single('profile_photo');
