import multer from 'multer';

export class UploadValidationError extends Error {}

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 3,
    fields: 10,
    parts: 13
  },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype.startsWith('image/')) {
      callback(new UploadValidationError('Uploaded photos must be image files.'));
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
