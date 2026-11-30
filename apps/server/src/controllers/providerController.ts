import type { Response } from 'express';
import { fileTypeFromBuffer } from 'file-type';
import { z } from 'zod';
import { pool } from '../config/db.js';
import type { AuthenticatedRequest } from './authController.js';
import {
  readCitizenshipImage,
  removeCitizenshipImage,
  removeCitizenshipImageByUrl,
  storeCitizenshipImage
} from '../services/providerCitizenshipStorage.js';
import {
  removeProfilePhoto,
  storeProfilePhoto
} from '../services/profilePhotoStorage.js';

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  location: z.string().trim().max(255).transform((value) => value || null).optional(),
  latitude: z.preprocess(
    (value) => (value === '' ? null : value),
    z.coerce.number().min(-90).max(90).nullable().optional()
  ),
  longitude: z.preprocess(
    (value) => (value === '' ? null : value),
    z.coerce.number().min(-180).max(180).nullable().optional()
  )
}).superRefine((value, ctx) => {
  const hasLatitude = value.latitude !== undefined && value.latitude !== null;
  const hasLongitude = value.longitude !== undefined && value.longitude !== null;
  if (hasLatitude !== hasLongitude) {
    ctx.addIssue({
      code: 'custom',
      path: [hasLatitude ? 'longitude' : 'latitude'],
      message: 'Latitude and longitude must be provided together.'
    });
  }
});

const availabilitySchema = z.object({ is_available: z.boolean() });

function getUploadedFiles(req: AuthenticatedRequest): Record<string, Express.Multer.File[]> {
  return req.files && !Array.isArray(req.files) ? req.files : {};
}

function getUploadedImage(
  files: Record<string, Express.Multer.File[]>,
  fieldName: string
): Express.Multer.File | undefined {
  return files[fieldName]?.[0];
}

export async function updateProviderProfile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const body = profileSchema.parse(req.body);
  const profilePhoto = getUploadedImage(getUploadedFiles(req), 'profile_photo');

  if (!Object.keys(body).length && !profilePhoto) {
    res.status(400).json({ error: 'Provide a profile name, location, or photo to update.' });
    return;
  }

  let photoUrl: string | null = null;
  let photoPath: string | null = null;
  if (profilePhoto) {
    const detectedType = await fileTypeFromBuffer(profilePhoto.buffer);
    if (!detectedType?.mime.startsWith('image/')) {
      res.status(400).json({ error: 'Profile photo must be a valid image.' });
      return;
    }
    const storedPhoto = await storeProfilePhoto(profilePhoto.buffer, detectedType.ext);
    photoUrl = storedPhoto.url;
    photoPath = storedPhoto.path;
  }

  try {
    const result = await pool.query(
      `
      UPDATE public.users
      SET
        name = COALESCE($2, name),
        location = CASE WHEN $3::boolean THEN $4 ELSE location END,
        profile_pic = COALESCE($5, profile_pic),
        latitude = CASE WHEN $6::boolean THEN $7 ELSE latitude END,
        longitude = CASE WHEN $6::boolean THEN $8 ELSE longitude END
      WHERE id = $1 AND role = 'provider'
      RETURNING id
      `,
      [
        req.user!.id,
        body.name ?? null,
        body.location !== undefined,
        body.location ?? null,
        photoUrl,
        body.latitude !== undefined || body.longitude !== undefined,
        body.latitude ?? null,
        body.longitude ?? null
      ]
    );
    if (!result.rowCount) {
      if (photoPath) await removeProfilePhoto(photoPath);
      res.status(404).json({ error: 'Provider account not found.' });
      return;
    }

  } catch (error) {
    if (photoPath) {
      try {
        await removeProfilePhoto(photoPath);
      } catch (cleanupError) {
        console.error('Failed to remove a profile photo after profile update failed:', cleanupError);
      }
    }
    throw error;
  }

  const updatedProfile = await pool.query(
    `
    SELECT
      u.id, u.role, u.name, u.email, u.location,
      u.profile_pic,
      u.profile_pic AS profile_photo_url,
      u.category_id, c.name AS category_name, u.is_available,
      u.latitude::double precision AS latitude,
      u.longitude::double precision AS longitude,
      COALESCE(pc.verification_status, 'pending') AS verification_status,
      pc.rejection_reason,
      pc.citizenship_front_url, pc.citizenship_back_url,
      pc.created_at AS citizenship_created_at,
      pc.updated_at AS citizenship_updated_at
    FROM public.users AS u
    LEFT JOIN public.categories AS c ON c.id = u.category_id
    LEFT JOIN public.provider_citizenship AS pc ON pc.user_id = u.id
    WHERE u.id = $1 AND u.role = 'provider'
    `,
    [req.user!.id]
  );
  if (!updatedProfile.rowCount) {
    res.status(404).json({ error: 'Provider account not found.' });
    return;
  }
  res.json({ profile: updatedProfile.rows[0] });
}

export async function updateProviderAvailability(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { is_available: isAvailable } = availabilitySchema.parse(req.body);
  const result = await pool.query(
    `
    UPDATE public.users
    SET is_available = $2
    WHERE id = $1 AND role = 'provider'
    RETURNING is_available
    `,
    [req.user!.id, isAvailable]
  );
  if (!result.rowCount) {
    res.status(404).json({ error: 'Provider account not found.' });
    return;
  }
  res.json({ is_available: result.rows[0].is_available });
}

export async function reuploadProviderCitizenship(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const files = getUploadedFiles(req);
  const front = getUploadedImage(files, 'citizenship_front');
  const back = getUploadedImage(files, 'citizenship_back');
  if (!front || !back) {
    res.status(400).json({ error: 'Upload both the front and back citizenship photos.' });
    return;
  }

  const [frontType, backType] = await Promise.all([
    fileTypeFromBuffer(front.buffer),
    fileTypeFromBuffer(back.buffer)
  ]);
  if (!frontType?.mime.startsWith('image/') || !backType?.mime.startsWith('image/')) {
    res.status(400).json({ error: 'Both citizenship photos must be valid images.' });
    return;
  }

  const current = await pool.query<{
    citizenship_front_url: string | null;
    citizenship_back_url: string | null;
  }>(
    `
    SELECT citizenship_front_url, citizenship_back_url
    FROM public.provider_citizenship
    WHERE user_id = $1 AND verification_status = 'rejected'
    `,
    [req.user!.id]
  );
  if (!current.rowCount) {
    res.status(409).json({ error: 'Citizenship photos can only be re-uploaded after rejection.' });
    return;
  }

  const storedFiles: string[] = [];
  let citizenshipUpdated = false;
  try {
    const storedFront = await storeCitizenshipImage(front.buffer, frontType.ext);
    storedFiles.push(storedFront.path);
    const storedBack = await storeCitizenshipImage(back.buffer, backType.ext);
    storedFiles.push(storedBack.path);

    const result = await pool.query(
      `
      UPDATE public.provider_citizenship
      SET
        citizenship_front_url = $2,
        citizenship_back_url = $3,
        verification_status = 'pending',
        rejection_reason = NULL,
        updated_at = NOW()
      WHERE user_id = $1 AND verification_status = 'rejected'
      RETURNING citizenship_front_url, citizenship_back_url, verification_status, rejection_reason
      `,
      [req.user!.id, storedFront.url, storedBack.url]
    );
    if (!result.rowCount) {
      await Promise.allSettled(storedFiles.map(removeCitizenshipImage));
      storedFiles.length = 0;
      res.status(409).json({ error: 'Citizenship status changed. Reload and try again.' });
      return;
    }
    citizenshipUpdated = true;
    await pool.query('UPDATE public.users SET is_available = FALSE WHERE id = $1', [req.user!.id]);

    const oldUrls = [
      current.rows[0].citizenship_front_url,
      current.rows[0].citizenship_back_url
    ].filter((url): url is string => Boolean(url));
    const cleanupResults = await Promise.allSettled(oldUrls.map(removeCitizenshipImageByUrl));
    cleanupResults.forEach((cleanupResult) => {
      if (cleanupResult.status === 'rejected') {
        console.error('Failed to remove replaced citizenship photo:', cleanupResult.reason);
      }
    });

    res.json({ citizenship: result.rows[0] });
  } catch (error) {
    if (!citizenshipUpdated) {
      await Promise.allSettled(storedFiles.map(removeCitizenshipImage));
    }
    throw error;
  }
}

export async function getProviderCitizenshipImage(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const filename = req.params.filename;
  if (typeof filename !== 'string') {
    res.status(400).json({ error: 'Invalid citizenship image filename.' });
    return;
  }

  const url = `/api/admin/provider-citizenship/${filename}`;
  const result = await pool.query<{ user_id: number }>(
    `
    SELECT user_id
    FROM public.provider_citizenship
    WHERE citizenship_front_url = $1 OR citizenship_back_url = $1
    `,
    [url]
  );
  if (!result.rowCount) {
    res.status(404).json({ error: 'Citizenship image not found.' });
    return;
  }
  if (req.user!.role !== 'admin' && result.rows[0].user_id !== req.user!.id) {
    res.status(403).json({ error: 'You cannot access this citizenship image.' });
    return;
  }

  const image = await readCitizenshipImage(filename);
  if (!image) {
    res.status(404).json({ error: 'Citizenship image not found.' });
    return;
  }
  const detectedType = await fileTypeFromBuffer(image);
  if (!detectedType?.mime.startsWith('image/')) {
    res.status(500).json({ error: 'Stored citizenship image is invalid.' });
    return;
  }
  res.type(detectedType.mime).send(image);
}

