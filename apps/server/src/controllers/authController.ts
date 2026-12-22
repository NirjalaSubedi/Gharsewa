import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { fileTypeFromBuffer } from 'file-type';
import { detectAllowedImage, SAFE_SERVABLE_IMAGE_MIME_TYPES } from '../services/imageValidation.js';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from '../config/db.js';
import { sendNotification, sendEmailOrThrow } from '../services/emailService.js';
import {
  readCitizenshipImage,
  removeCitizenshipImage,
  removeCitizenshipImageByUrl,
  storeCitizenshipImage
} from '../services/providerCitizenshipStorage.js';
import {
  readProfilePhoto,
  removeProfilePhoto,
  removeProfilePhotoByUrl,
  storeProfilePhoto
} from '../services/profilePhotoStorage.js';

export type UserRole = 'taker' | 'provider' | 'admin';

export interface AuthUserPayload {
  id: number;
  email: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUserPayload;
}

const registerSchema = z
  .object({
    email: z.string().trim().email().toLowerCase().max(255),
    password: z.string().min(8).max(72),
    name: z.string().trim().min(2).max(100).optional(),
    location: z.string().trim().min(2).max(255).optional(),
    latitude: z.preprocess(
      (value) => (value === '' || value === null ? undefined : value),
      z.coerce.number().min(-90).max(90).optional()
    ),
    longitude: z.preprocess(
      (value) => (value === '' || value === null ? undefined : value),
      z.coerce.number().min(-180).max(180).optional()
    ),
    role: z.enum(['taker', 'provider']).default('taker'),
    category_id: z.preprocess(
      (value) => (value === '' || value === null ? undefined : value),
      z.coerce.number().int().positive().optional()
    ),
    service_price_npr: z.preprocess(
      (value) => (value === '' || value === null ? undefined : value),
      z.coerce.number().int().min(1).max(10_000_000).optional()
    )
  })
  .superRefine((value, ctx) => {
    if ((value.latitude === undefined) !== (value.longitude === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: [value.latitude === undefined ? 'latitude' : 'longitude'],
        message: 'Latitude and longitude must be provided together'
      });
    }
    if (value.role === 'provider' && value.category_id === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['category_id'],
        message: 'A provider category is required.'
      });
    }
    if (value.role === 'provider' && !value.name) {
      ctx.addIssue({
        code: 'custom',
        path: ['name'],
        message: 'A provider name is required.'
      });
    }
    if (value.role === 'provider' && value.service_price_npr === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['service_price_npr'],
        message: 'A service price is required for provider accounts.'
      });
    }
    if (value.role === 'taker' && value.category_id !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['category_id'],
        message: 'Categories can only be selected for provider accounts.'
      });
    }
    if (value.role === 'taker' && value.service_price_npr !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['service_price_npr'],
        message: 'Service prices can only be set for provider accounts.'
      });
    }
  });

const profilePhotoSchema = z.custom<Express.Multer.File>(isUploadedFile, {
  message: 'Profile photo must be an image no larger than 5 MB.'
});

function isUploadedFile(value: unknown): value is Express.Multer.File {
  if (typeof value !== 'object' || value === null) return false;
  const file = value as Partial<Express.Multer.File>;
  return (
    Buffer.isBuffer(file.buffer) &&
    typeof file.mimetype === 'string' &&
    SAFE_SERVABLE_IMAGE_MIME_TYPES.has(file.mimetype) &&
    typeof file.size === 'number' &&
    file.size > 0 &&
    file.size <= 5 * 1024 * 1024
  );
}

const providerFilesSchema = z.object({
  citizenship_front: z.custom<Express.Multer.File>(isUploadedFile, {
    message: 'Citizenship front photo is required and must be an image no larger than 5 MB.'
  }),
  citizenship_back: z.custom<Express.Multer.File>(isUploadedFile, {
    message: 'Citizenship back photo is required and must be an image no larger than 5 MB.'
  })
});

const verifySchema = z.object({
  email: z.string().trim().email().toLowerCase().max(255),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code')
});

const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase().max(255),
  password: z.string().min(1).max(72),
  latitude: z.preprocess(
    (value) => (value === '' || value === null ? undefined : value),
    z.coerce.number().min(-90).max(90).optional()
  ),
  longitude: z.preprocess(
    (value) => (value === '' || value === null ? undefined : value),
    z.coerce.number().min(-180).max(180).optional()
  )
}).superRefine((value, ctx) => {
  if ((value.latitude === undefined) !== (value.longitude === undefined)) {
    ctx.addIssue({
      code: 'custom',
      path: [value.latitude === undefined ? 'latitude' : 'longitude'],
      message: 'Latitude and longitude must be provided together'
    });
  }
});

const changeAccountPasswordSchema = z.object({
  current_password: z.string().min(1).max(72),
  new_password: z.string().min(8).max(72)
});

const deleteProviderAccountSchema = z.object({
  current_password: z.string().min(1).max(72)
});

const providerVerificationParamsSchema = z.object({
  id: z.coerce.number().int().positive()
});

const providerVerificationBodySchema = z.object({
  status: z.enum(['approved', 'rejected']),
  rejectionReason: z.string().trim().min(1).max(1000).optional()
});

const providerBlockBodySchema = z.object({
  blocked: z.boolean()
});

const adminUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  role: z.enum(['taker', 'provider']).optional()
});

function createToken(user: AuthUserPayload): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required.');
  }
  return jwt.sign(user, secret, { expiresIn: '7d' });
}

export async function register(req: Request, res: Response): Promise<void> {
  const body = registerSchema.parse(req.body);
  const uploadedFiles = req.files as Record<string, Express.Multer.File[]> | undefined;
  const hasCitizenshipFiles = Boolean(
    uploadedFiles?.citizenship_front?.length || uploadedFiles?.citizenship_back?.length
  );
  const uploadedProfilePhoto = uploadedFiles?.profile_photo?.[0];
  if (!uploadedProfilePhoto) {
    res.status(400).json({ error: 'Profile photo is compulsory.' });
    return;
  }
  const profilePhoto = profilePhotoSchema.parse(uploadedProfilePhoto);
  let providerFiles: z.infer<typeof providerFilesSchema> | undefined;
  if (body.role === 'provider') {
    providerFiles = providerFilesSchema.parse({
      citizenship_front: uploadedFiles?.citizenship_front?.[0],
      citizenship_back: uploadedFiles?.citizenship_back?.[0]
    });
  } else if (hasCitizenshipFiles) {
    res.status(400).json({ error: 'Citizenship photos can only be uploaded for provider accounts.' });
    return;
  }

  let citizenshipTypes: Array<Awaited<ReturnType<typeof detectAllowedImage>>>;
  try {
    citizenshipTypes = providerFiles
      ? await Promise.all([
        detectAllowedImage(providerFiles.citizenship_front.buffer),
        detectAllowedImage(providerFiles.citizenship_back.buffer)
      ])
      : [];
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
    return;
  }
  let profilePhotoType: Awaited<ReturnType<typeof detectAllowedImage>> | undefined;
  try {
    profilePhotoType = profilePhoto
      ? await detectAllowedImage(profilePhoto.buffer)
      : undefined;
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
    return;
  }

  const passwordHash = await bcrypt.hash(body.password, 12);
  const otp = crypto.randomInt(100000, 1000000).toString();
  const client = await pool.connect();
  const storedPaths: string[] = [];
  const storedProfilePhotoPaths: string[] = [];
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;

    if (body.role === 'provider') {
      const categoryResult = await client.query(
        'SELECT id FROM public.categories WHERE id = $1 AND is_active = TRUE FOR SHARE',
        [body.category_id]
      );
      if (!categoryResult.rowCount) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        res.status(400).json({ error: 'The selected provider category is unavailable.' });
        return;
      }
    }

    const userResult = await client.query(
      `
      INSERT INTO public.users (
        email,
        password,
        name,
        role,
        category_id,
        service_price_npr,
        location,
        latitude,
        longitude,
        is_email_verified,
        otp_code,
        otp_expires_at,
        created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE, $10, NOW() + INTERVAL '1 minute', NOW())
      RETURNING id
      `,
      [
        body.email,
        passwordHash,
        body.name ?? null,
        body.role,
        body.category_id ?? null,
        body.service_price_npr ?? null,
        body.location ?? null,
        body.latitude ?? null,
        body.longitude ?? null,
        otp
      ]
    );
    const userId = userResult.rows[0].id;

    if (profilePhoto && profilePhotoType) {
      const storedPhoto = await storeProfilePhoto(profilePhoto.buffer, profilePhotoType.extension);
      storedProfilePhotoPaths.push(storedPhoto.path);
      await client.query(
        'UPDATE public.users SET profile_pic = $2 WHERE id = $1',
        [userId, storedPhoto.url]
      );
    }

    if (providerFiles && citizenshipTypes[0] && citizenshipTypes[1]) {
      const frontImage = await storeCitizenshipImage(
        providerFiles.citizenship_front.buffer,
        citizenshipTypes[0].extension
      );
      storedPaths.push(frontImage.path);
      const backImage = await storeCitizenshipImage(
        providerFiles.citizenship_back.buffer,
        citizenshipTypes[1].extension
      );
      storedPaths.push(backImage.path);

      await client.query(
        `
        INSERT INTO public.provider_citizenship (
          user_id,
          citizenship_front_url,
          citizenship_back_url
        )
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id) DO UPDATE SET
          citizenship_front_url = EXCLUDED.citizenship_front_url,
          citizenship_back_url = EXCLUDED.citizenship_back_url,
          verification_status = 'pending',
          rejection_reason = NULL,
          updated_at = NOW()
        `,
        [userId, frontImage.url, backImage.url]
      );
    }

    await client.query('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Failed to roll back account registration:', rollbackError);
      }
    }
    for (const path of storedPaths) {
      try {
        await removeCitizenshipImage(path);
      } catch (cleanupError) {
        console.error('Failed to remove citizenship image after registration failure:', cleanupError);
      }
    }
    for (const path of storedProfilePhotoPaths) {
      try {
        await removeProfilePhoto(path);
      } catch (cleanupError) {
        console.error('Failed to remove profile photo after registration failure:', cleanupError);
      }
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23505'
    ) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }
    console.error('Account registration failed:', error);
    res.status(500).json({ error: 'Unable to create account. Please try again.' });
    return;
  } finally {
    client.release();
  }

  try {
    await sendEmailOrThrow({
      to: body.email,
      subject: 'Verify your GharSewa email',
      text: `Your GharSewa verification code is ${otp}. It expires in 1 minute.`
    });
  } catch (emailError) {
    console.error('Failed to send verification OTP:', emailError);
    res.status(502).json({ error: 'Failed to send verification code. Please try again.' });
    return;
  }

  res.status(201).json({
    message: 'Verification code sent to your email',
    email: body.email
  });
}

export async function getProfilePhoto(req: Request, res: Response): Promise<void> {
  const filename = req.params.filename;
  if (typeof filename !== 'string') {
    res.status(400).json({ error: 'Invalid profile photo filename' });
    return;
  }

  const url = `/api/auth/profile-photo/${filename}`;
  const result = await pool.query(
    'SELECT 1 FROM public.users WHERE profile_pic = $1',
    [url]
  );
  if (!result.rowCount) {
    res.status(404).json({ error: 'Profile photo not found' });
    return;
  }

  const image = await readProfilePhoto(filename);
  if (!image) {
    res.status(404).json({ error: 'Profile photo not found' });
    return;
  }

  const fileType = await fileTypeFromBuffer(image);
  if (!fileType || !SAFE_SERVABLE_IMAGE_MIME_TYPES.has(fileType.mime)) {
    res.status(500).json({ error: 'Stored profile photo is invalid' });
    return;
  }
  res.type(fileType.mime).send(image);
}

/** Per-user OTP attempt tracking (memory). 8 failures within 10 minutes
 * locks out further OTP attempts for 15 minutes, which makes 6-digit brute
 * force (1 in a million per attempt) infeasible even if the IP-based limiter
 * is bypassed by IP rotation. */
const OTP_MAX_FAILURES_PER_WINDOW = 8;
const OTP_FAILURE_WINDOW_MS = 10 * 60_000;
const OTP_LOCKOUT_MS = 15 * 60_000;
const otpFailureCounts = new Map<string, number[]>();

function getOtpState(email: string): { lockedUntil: number; failures: number[] } {
  const now = Date.now();
  const failures = (otpFailureCounts.get(email) ?? []).filter(
    (timestamp) => now - timestamp < OTP_FAILURE_WINDOW_MS
  );
  otpFailureCounts.set(email, failures);
  return { lockedUntil: failures.length >= OTP_MAX_FAILURES_PER_WINDOW ? now + OTP_LOCKOUT_MS : 0, failures };
}

export async function verifyEmail(req: Request, res: Response): Promise<void> {
  const body = verifySchema.parse(req.body);

  const { lockedUntil } = getOtpState(body.email);
  if (Date.now() < lockedUntil) {
    res.status(429).json({
      error: 'Too many verification attempts. Please try again in 15 minutes.'
    });
    return;
  }

  const result = await pool.query(
    `
    SELECT id, email, role, otp_code, otp_expires_at, is_email_verified, is_blocked, is_deleted
    FROM public.users
    WHERE email = $1
    `,
    [body.email]
  );

  if (!result.rowCount) {
    res.status(400).json({ error: 'User or verification code not found' });
    return;
  }

  const user = result.rows[0];

  if (user.is_deleted) {
    res.status(403).json({ error: 'This account is no longer available' });
    return;
  }
  if (user.is_blocked) {
    res.status(403).json({ error: 'This account has been blocked by an administrator' });
    return;
  }

  if (user.is_email_verified) {
    res.status(400).json({ error: 'Email is already verified' });
    return;
  }

  if (!user.otp_code || !user.otp_expires_at || new Date(user.otp_expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Verification code expired' });
    return;
  }

  if (user.otp_code !== body.otp) {
    getOtpState(body.email).failures.push(Date.now());
    res.status(400).json({ error: 'Invalid verification code' });
    return;
  }

  otpFailureCounts.delete(body.email);

  await pool.query(
    `
    UPDATE public.users
    SET is_email_verified = TRUE, otp_code = NULL, otp_expires_at = NULL
    WHERE id = $1
    `,
    [user.id]
  );

  await sendNotification({
    to: body.email,
    subject: user.role === 'provider' ? 'Provider registration received' : 'Welcome to GharSewa',
    text:
      user.role === 'provider'
        ? 'Your email is verified. An admin must verify your citizenship photo before you can log in.'
        : 'Your email has been verified and your account is ready.'
  });

  res.json({
    message:
      user.role === 'provider'
        ? 'Email verified. Provider account awaits admin verification.'
        : 'Email verified successfully.',
    token:
      user.role === 'provider'
        ? null
        : createToken({ id: user.id, email: user.email, role: user.role })
  });
}

export const verifyOtp = verifyEmail;

/** Resend the signup verification OTP (replaces the existing one). */
const resendOtpSchema = z.object({
  email: z.string().trim().email().toLowerCase().max(255)
});

export async function resendVerificationOtp(req: Request, res: Response): Promise<void> {
  const { email } = resendOtpSchema.parse(req.body);

  const result = await pool.query(
    `
    SELECT id, role, otp_code, otp_expires_at, is_email_verified, is_deleted, is_blocked
    FROM public.users
    WHERE email = $1
    `,
    [email]
  );

  if (!result.rowCount) {
    res.status(404).json({ error: 'No account found for this email' });
    return;
  }

  const user = result.rows[0];

  if (user.is_deleted) {
    res.status(403).json({ error: 'This account is no longer available' });
    return;
  }
  if (user.is_blocked) {
    res.status(403).json({ error: 'This account has been blocked by an administrator' });
    return;
  }
  if (user.is_email_verified) {
    res.status(400).json({ error: 'Email is already verified' });
    return;
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  await pool.query(
    `
    UPDATE public.users
    SET otp_code = $2, otp_expires_at = NOW() + INTERVAL '1 minute'
    WHERE id = $1
    `,
    [user.id, otp]
  );

  try {
    await sendEmailOrThrow({
      to: email,
      subject: 'Verify your GharSewa email',
      text: `Your GharSewa verification code is ${otp}. It expires in 1 minute.`
    });
  } catch (emailError) {
    console.error('Failed to resend verification OTP:', emailError);
    res.status(502).json({ error: 'Failed to send verification code. Please try again later.' });
    return;
  }

  res.json({ message: 'A new verification code has been sent to your email.' });
}

const resetPasswordRequestSchema = z.object({
  email: z.string().trim().email().toLowerCase().max(255)
});

const resetPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase().max(255),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  new_password: z.string().min(8).max(72)
});

/** Forgot-password request rate limiting (memory): 5 requests per email per 15 minutes. */
const PASSWORD_RESET_MAX_REQUESTS_PER_WINDOW = 5;
const PASSWORD_RESET_REQUEST_WINDOW_MS = 15 * 60_000;
const passwordResetRequestCounts = new Map<string, number[]>();

function checkPasswordResetRequestState(email: string): boolean {
  const now = Date.now();
  const requests = (passwordResetRequestCounts.get(email) ?? []).filter(
    (timestamp) => now - timestamp < PASSWORD_RESET_REQUEST_WINDOW_MS
  );
  passwordResetRequestCounts.set(email, requests);
  return requests.length < PASSWORD_RESET_MAX_REQUESTS_PER_WINDOW;
}

export async function requestPasswordReset(req: Request, res: Response): Promise<void> {
  const { email } = resetPasswordRequestSchema.parse(req.body);

  if (!checkPasswordResetRequestState(email)) {
    res.status(429).json({
      error: 'Too many password reset requests. Try again in 15 minutes.'
    });
    return;
  }

  const result = await pool.query(
    'SELECT id, is_deleted, is_blocked FROM public.users WHERE email = $1',
    [email]
  );

  // Always report success (even for unknown emails) to avoid account enumeration.
  if (!result.rowCount || result.rows[0].is_deleted || result.rows[0].is_blocked) {
    res.json({ message: 'If that email is registered, a reset code has been sent.' });
    return;
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  await pool.query(
    `
    UPDATE public.users
    SET password_reset_otp = $2,
        password_reset_otp_expires_at = NOW() + INTERVAL '1 minute'
    WHERE id = $1
    `,
    [result.rows[0].id, otp]
  );

  passwordResetRequestCounts.get(email)!.push(Date.now());

  try {
    await sendEmailOrThrow({
      to: email,
      subject: 'GharSewa password reset code',
      text: `Your GharSewa password reset code is ${otp}. It expires in 1 minute. If you did not request this, you can safely ignore this message.`
    });
  } catch (emailError) {
    console.error('Failed to send password reset OTP:', emailError);
    res.status(502).json({ error: 'Failed to send reset code. Please try again later.' });
    return;
  }

  res.json({ message: 'A reset code has been sent to your email.' });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  const body = resetPasswordSchema.parse(req.body);
  const { lockedUntil } = getOtpState(body.email);
  if (Date.now() < lockedUntil) {
    res.status(429).json({
      error: 'Too many verification attempts. Please try again in 15 minutes.'
    });
    return;
  }

  const result = await pool.query(
    `
    SELECT id, email, password_reset_otp, password_reset_otp_expires_at, is_blocked, is_deleted
    FROM public.users
    WHERE email = $1
    `,
    [body.email]
  );

  if (!result.rowCount || result.rows[0].is_deleted) {
    res.status(400).json({ error: 'Invalid reset code' });
    return;
  }

  const user = result.rows[0];
  if (user.is_blocked) {
    res.status(403).json({ error: 'This account has been blocked by an administrator' });
    return;
  }

  if (
    !user.password_reset_otp ||
    !user.password_reset_otp_expires_at ||
    new Date(user.password_reset_otp_expires_at).getTime() < Date.now()
  ) {
    res.status(400).json({ error: 'Reset code expired' });
    return;
  }

  if (user.password_reset_otp !== body.otp) {
    getOtpState(body.email).failures.push(Date.now());
    res.status(400).json({ error: 'Invalid reset code' });
    return;
  }

  otpFailureCounts.delete(body.email);
  passwordResetRequestCounts.delete(body.email);

  const newPasswordHash = await bcrypt.hash(body.new_password, 12);
  await pool.query(
    `
    UPDATE public.users
    SET password = $2,
        password_reset_otp = NULL,
        password_reset_otp_expires_at = NULL
    WHERE id = $1
    `,
    [user.id, newPasswordHash]
  );

  res.json({ message: 'Password updated successfully.' });
}

/** Per-user login attempt throttling (memory) on top of the IP rate limiter:
 * 10 failures within 5 minutes locks the email out for 30 minutes, which
 * blocks credential stuffing that rotates source IPs. */
const LOGIN_MAX_FAILURES_PER_WINDOW = 10;
const LOGIN_FAILURE_WINDOW_MS = 5 * 60_000;
const LOGIN_LOCKOUT_MS = 30 * 60_000;
const loginFailureCounts = new Map<string, number[]>();

function checkLoginState(email: string): boolean {
  const now = Date.now();
  const failures = (loginFailureCounts.get(email) ?? []).filter(
    (timestamp) => now - timestamp < LOGIN_FAILURE_WINDOW_MS
  );
  const locked = failures.length >= LOGIN_MAX_FAILURES_PER_WINDOW;
  loginFailureCounts.set(email, failures);
  return !locked;
}

/**
 * Reverse-geocodes coordinates into a human-readable place name via the
 * free Nominatim (OpenStreetMap) API. Falls back to null on any failure
 * (network errors, missing response fields) so login is never blocked.
 */
async function resolvePlaceName(
  latitude: number,
  longitude: number
): Promise<string | null> {
  try {
    const url =
      `https://nominatim.openstreetmap.org/reverse` +
      `?lat=${encodeURIComponent(String(latitude))}` +
      `&lon=${encodeURIComponent(String(longitude))}` +
      `&format=json&addressdetails=1&zoom=12&accept-language=en`;
    const response = await fetch(url, {
      headers: { 'User-Agent': 'GharSewa/1.0 (login alerts)' },
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      country_code?: string;
      display_name?: string;
    };
    const name = data.display_name?.split(',').map((s) => s.trim());
    if (!name || name.length === 0) return null;
    // Drop the leading house-number/road segments, keep the meaningful ones.
    // Some OSM entries carry Devanagari names even with accept-language=en,
    // so drop any segment containing Devanagari characters (U+0900–U+097F).
    const meaningful = name
      .filter((part) => !/[\u0900-\u097F]/.test(part))
      .slice(0, 4);
    if (meaningful.length === 0) {
      return data.country_code === 'np' ? 'Nepal' : null;
    }
    return meaningful.join(', ');
  } catch {
    return null;
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  const body = loginSchema.parse(req.body);

  if (!checkLoginState(body.email)) {
    res.status(429).json({
      error: 'Too many login attempts for this email. Please try again in 30 minutes.'
    });
    return;
  }

  const result = await pool.query(
    `
    SELECT
      u.id,
      u.email,
      u.password,
      u.role,
      u.is_email_verified,
      u.is_blocked,
      u.is_deleted,
      pc.verification_status
    FROM public.users AS u
    LEFT JOIN public.provider_citizenship AS pc ON pc.user_id = u.id
    WHERE u.email = $1
    `,
    [body.email]
  );

  if (!result.rowCount) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const user = result.rows[0];

  const passwordValid = await bcrypt.compare(body.password, user.password);
  if (!passwordValid) {
    const now = Date.now();
    const failures = (loginFailureCounts.get(body.email) ?? []).filter(
      (timestamp) => now - timestamp < LOGIN_FAILURE_WINDOW_MS
    );
    failures.push(now);
    loginFailureCounts.set(body.email, failures);
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }
  loginFailureCounts.delete(body.email);

  if (user.is_deleted) {
    res.status(403).json({ error: 'This account is no longer available' });
    return;
  }
  if (user.is_blocked) {
    res.status(403).json({ error: 'This account has been blocked by an administrator' });
    return;
  }

  if (!user.is_email_verified) {
    res.status(403).json({ error: 'Email verification required' });
    return;
  }

  // Providers must not be able to sign in while their citizenship is still
  // pending admin review. Rejected providers keep access so they can
  // re-upload corrected citizenship photos.
  if (user.role === 'provider' && user.verification_status !== 'approved' && user.verification_status !== 'rejected') {
    res.status(403).json({
      error: 'Your provider account is awaiting admin verification. You will be able to log in after your citizenship photos are reviewed.'
    });
    return;
  }

  await pool.query(
    `
    UPDATE public.users
    SET last_login_at = NOW(),
        latitude = COALESCE($2, latitude),
        longitude = COALESCE($3, longitude)
    WHERE id = $1
    `,
    [user.id, body.latitude ?? null, body.longitude ?? null]
  );

  const loginTime = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'Asia/Kathmandu'
  }).format(new Date());

  const hasLocation = body.latitude !== undefined && body.longitude !== undefined;
  const coordinates = hasLocation ? `${body.latitude}, ${body.longitude}` : null;

  // Fire-and-forget: the login response should not depend on geocoding
  // or SMTP success.
  void (async () => {
    let locationInfo = '';
    if (coordinates) {
      const placeName = await resolvePlaceName(
        body.latitude as number,
        body.longitude as number
      );
      locationInfo = placeName
        ? `Location: ${placeName}`
        : `Location: ${coordinates} (Nepal)`;
    }
    await sendNotification({
      to: user.email,
      subject: 'GharSewa login alert',
      text: [
        'Your GharSewa account was just signed in.',
        `Time (Nepal): ${loginTime}`,
        locationInfo,
        'If this was not you, please change your password immediately and contact GharSewa support.'
      ].filter(Boolean).join('\n')
    });
  })();
  // Check if it's the user's first login
  const isFirstLogin = !user.last_login_at;

  // Send welcome email for first-time login
  if (isFirstLogin) {
    await sendNotification({
      to: user.email,
      subject: 'Welcome to GharSewa',
      text: 'Thank you for joining GharSewa! We are excited to have you on board. Explore our services and let us know how we can assist you.',
    });
  }

  res.json({
    token: createToken({ id: user.id, email: user.email, role: user.role }),

    user: {
      id: user.id,
      email: user.email,
      role: user.role
    }
  });
}

export async function me(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await pool.query(
    `
    SELECT
      u.id,
      u.email,
      u.name,
      u.location,
      u.profile_pic,
      u.profile_pic AS profile_photo_url,
      u.category_id,
      c.name AS category_name,
      u.service_price_npr,
      u.latitude::double precision AS latitude,
      u.longitude::double precision AS longitude,
      u.role,
      u.is_email_verified,
      pc.citizenship_front_url,
      pc.citizenship_back_url,
      COALESCE(pc.verification_status, 'pending') AS verification_status,
      pc.rejection_reason,
      pc.created_at AS citizenship_created_at,
      pc.updated_at AS citizenship_updated_at,
      u.created_at,
      u.last_login_at
    FROM public.users AS u
    LEFT JOIN public.provider_citizenship AS pc ON pc.user_id = u.id
    LEFT JOIN public.categories c ON u.category_id = c.id
    WHERE u.id = $1
    `,
    [req.user!.id]
  );

  res.json(result.rows[0] ?? null);
}

export async function updateTakerProfile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const body = z.object({
    name: z.string().trim().min(2).max(100),
    location: z.string().trim().max(255).transform((value) => value || null)
  }).parse(req.body);
  const profilePhoto = req.file ? profilePhotoSchema.parse(req.file) : undefined;
  let profilePhotoType: Awaited<ReturnType<typeof detectAllowedImage>> | undefined;
  try {
    profilePhotoType = profilePhoto
      ? await detectAllowedImage(profilePhoto.buffer)
      : undefined;
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
    return;
  }

  let photoUrl: string | null = null;
  let photoPath: string | null = null;
  if (profilePhoto && profilePhotoType) {
    const storedPhoto = await storeProfilePhoto(profilePhoto.buffer, profilePhotoType.extension);
    photoUrl = storedPhoto.url;
    photoPath = storedPhoto.path;
  }

  let result;
  try {
    result = await pool.query(
      `
      UPDATE public.users
      SET
        name = $2,
        location = $3,
        profile_pic = COALESCE($4, profile_pic)
      WHERE id = $1 AND role = 'taker'
      RETURNING
        id, email, name, location, profile_pic,
        profile_pic AS profile_photo_url, role, is_email_verified, created_at
      `,
      [req.user!.id, body.name, body.location, photoUrl]
    );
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
  if (!result.rowCount) {
    if (photoPath) await removeProfilePhoto(photoPath);
    res.status(404).json({ error: 'Taker account not found.' });
    return;
  }
  res.json({ profile: result.rows[0] });
}

export async function changeTakerPassword(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  await changeAccountPassword(req, res, 'taker');
}

export async function changeProviderPassword(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  await changeAccountPassword(req, res, 'provider');
}

async function changeAccountPassword(
  req: AuthenticatedRequest,
  res: Response,
  role: 'taker' | 'provider'
): Promise<void> {
  const body = changeAccountPasswordSchema.parse(req.body);
  const accountResult = await pool.query<{ password: string }>(
    'SELECT password FROM public.users WHERE id = $1 AND role = $2',
    [req.user!.id, role]
  );
  if (!accountResult.rowCount) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const currentPasswordMatches = await bcrypt.compare(
    body.current_password,
    accountResult.rows[0].password
  );
  if (!currentPasswordMatches) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  if (await bcrypt.compare(body.new_password, accountResult.rows[0].password)) {
    res.status(400).json({ error: 'Choose a password different from your current password.' });
    return;
  }

  const newPasswordHash = await bcrypt.hash(body.new_password, 12);
  await pool.query(
    'UPDATE public.users SET password = $2 WHERE id = $1 AND role = $3',
    [req.user!.id, newPasswordHash, role]
  );
  res.json({ message: 'Password updated successfully.' });
}

export async function deleteOwnProviderAccount(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { current_password: currentPassword } = deleteProviderAccountSchema.parse(req.body);
  const client = await pool.connect();
  let deletedProfilePhoto: string | null = null;
  const citizenshipImageUrls: string[] = [];

  try {
    await client.query('BEGIN');
    const account = await client.query<{ password: string; profile_pic: string | null }>(
      `
      SELECT password, profile_pic
      FROM public.users
      WHERE id = $1 AND role = 'provider'
      FOR UPDATE
      `,
      [req.user!.id]
    );
    if (!account.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Provider account not found.' });
      return;
    }
    if (!(await bcrypt.compare(currentPassword, account.rows[0].password))) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }

    deletedProfilePhoto = account.rows[0].profile_pic;
    const images = await client.query<{
      citizenship_front_url: string | null;
      citizenship_back_url: string | null;
    }>(
      `
      SELECT citizenship_front_url, citizenship_back_url
      FROM public.provider_citizenship
      WHERE user_id = $1
      `,
      [req.user!.id]
    );
    for (const image of images.rows) {
      for (const url of [image.citizenship_front_url, image.citizenship_back_url]) {
        if (url?.startsWith('/api/admin/provider-citizenship/')) {
          citizenshipImageUrls.push(url);
        }
      }
    }

    const deleted = await client.query(
      `DELETE FROM public.users WHERE id = $1 AND role = 'provider'`,
      [req.user!.id]
    );
    if (!deleted.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Provider account not found.' });
      return;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  const cleanupTasks = [
    ...citizenshipImageUrls.map((url) => removeCitizenshipImageByUrl(url)),
    ...(deletedProfilePhoto?.startsWith('/uploads/') ||
      deletedProfilePhoto?.startsWith('/api/auth/profile-photo/')
      ? [removeProfilePhotoByUrl(deletedProfilePhoto)]
      : [])
  ];
  const cleanupResults = await Promise.allSettled(cleanupTasks);
  const cleanupFailures = cleanupResults.filter((result) => result.status === 'rejected');
  for (const failure of cleanupFailures) {
    if (failure.status === 'rejected') {
      console.error('Failed to remove a provider image after account deletion:', failure.reason);
    }
  }

  res.json({
    message: 'Provider account deleted.',
    ...(cleanupFailures.length > 0
      ? { cleanupWarning: 'Account was deleted, but one or more profile images could not be removed.' }
      : {})
  });
}

export async function updateProviderVerification(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { id } = providerVerificationParamsSchema.parse(req.params);
  const body = providerVerificationBodySchema.parse(req.body);

  if (body.status === 'rejected' && !body.rejectionReason) {
    res.status(400).json({ error: 'A rejection reason is required' });
    return;
  }

  const result = await pool.query(
    `
    UPDATE public.provider_citizenship AS pc
    SET
      verification_status = $2,
      rejection_reason = $3,
      updated_at = NOW()
    FROM public.users AS u
    WHERE pc.user_id = $1
      AND u.id = pc.user_id
      AND u.role = 'provider'
      AND u.is_deleted = FALSE
    RETURNING pc.user_id AS id, u.email, pc.verification_status, pc.rejection_reason, pc.updated_at
    `,
    [id, body.status, body.status === 'rejected' ? body.rejectionReason : null]
  );

  if (!result.rowCount) {
    res.status(404).json({ error: 'Provider not found' });
    return;
  }

  res.json({
    message: `Provider ${body.status}`,
    provider: result.rows[0]
  });
}

export async function updateProviderBlockStatus(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { id } = providerVerificationParamsSchema.parse(req.params);
  const { blocked } = providerBlockBodySchema.parse(req.body);

  const result = await pool.query(
    `
    UPDATE public.users
    SET is_blocked = $2
    WHERE id = $1 AND role = 'provider' AND is_deleted = FALSE
    RETURNING id, email, is_blocked
    `,
    [id, blocked]
  );

  if (!result.rowCount) {
    res.status(404).json({ error: 'Provider not found' });
    return;
  }

  res.json({ provider: result.rows[0] });
}

export async function deleteProviderAccount(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { id } = providerVerificationParamsSchema.parse(req.params);
  const client = await pool.connect();
  const imageUrls: string[] = [];
  let deletedProvider: { id: number; email: string } | undefined;

  try {
    await client.query('BEGIN');
    const images = await client.query<{
      citizenship_front_url: string | null;
      citizenship_back_url: string | null;
    }>(
      `
      SELECT citizenship_front_url, citizenship_back_url
      FROM public.provider_citizenship
      WHERE user_id = $1
      `,
      [id]
    );
    for (const image of images.rows) {
      for (const url of [image.citizenship_front_url, image.citizenship_back_url]) {
        if (url?.startsWith('/api/admin/provider-citizenship/')) imageUrls.push(url);
      }
    }

    const result = await client.query<{ id: number; email: string }>(
      `
      DELETE FROM public.users
      WHERE id = $1 AND role = 'provider'
      RETURNING id, email
      `,
      [id]
    );
    if (!result.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Provider not found' });
      return;
    }

    deletedProvider = result.rows[0];
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  if (!deletedProvider) {
    throw new Error('Provider deletion did not return a deleted account.');
  }

  const cleanupResults = await Promise.allSettled(
    imageUrls.map((url) => removeCitizenshipImageByUrl(url))
  );
  const cleanupFailures = cleanupResults.filter((result) => result.status === 'rejected');
  for (const failure of cleanupFailures) {
    if (failure.status === 'rejected') {
      console.error('Failed to remove a citizenship image after provider deletion:', failure.reason);
    }
  }

  res.json({
    provider: deletedProvider,
    ...(cleanupFailures.length > 0
      ? { cleanupWarning: 'Provider was deleted, but one or more citizenship images could not be removed.' }
      : {})
  });
}

export async function getProviderCitizenshipImage(
  req: Request,
  res: Response
): Promise<void> {
  const filename = req.params.filename;
  if (typeof filename !== 'string') {
    res.status(400).json({ error: 'Invalid citizenship image filename' });
    return;
  }

  const result = await pool.query(
    `
    SELECT 1
    FROM public.provider_citizenship
    WHERE citizenship_front_url = $1 OR citizenship_back_url = $1
    `,
    [`/api/admin/provider-citizenship/${filename}`]
  );
  if (!result.rowCount) {
    res.status(404).json({ error: 'Citizenship image not found' });
    return;
  }

  const image = await readCitizenshipImage(filename);
  if (!image) {
    res.status(404).json({ error: 'Citizenship image not found' });
    return;
  }

  const fileType = await fileTypeFromBuffer(image);
  if (!fileType || !SAFE_SERVABLE_IMAGE_MIME_TYPES.has(fileType.mime)) {
    res.status(500).json({ error: 'Stored citizenship image is invalid' });
    return;
  }
  res.type(fileType.mime).send(image);
}

export async function listUsers(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { page, limit, role } = adminUsersQuerySchema.parse(req.query);
  const isAdmin = req.user!.role === 'admin';
  const resultPage = isAdmin ? page : 1;
  const resultLimit = isAdmin ? limit : 1;
  const offset = (resultPage - 1) * resultLimit;

  const [usersResult, countResult] = await Promise.all([
    pool.query(
      `
      SELECT
        u.id,
        u.email,
        u.location,
        u.latitude,
        u.longitude,
        u.role,
        u.is_email_verified,
        u.is_blocked,
        u.is_deleted,
        pc.citizenship_front_url,
        pc.citizenship_back_url,
        pc.verification_status,
        pc.rejection_reason,
        pc.created_at AS citizenship_created_at,
        pc.updated_at AS citizenship_updated_at,
        u.created_at,
        u.last_login_at
      FROM public.users AS u
      LEFT JOIN public.provider_citizenship AS pc ON pc.user_id = u.id
      WHERE TRUE
        ${isAdmin ? (role ? 'AND u.role = $3' : '') : 'AND u.id = $3'}
      ORDER BY u.created_at DESC, u.id DESC
      LIMIT $1 OFFSET $2
      `,
      isAdmin ? (role ? [resultLimit, offset, role] : [resultLimit, offset]) : [resultLimit, offset, req.user!.id]
    ),
    isAdmin
      ? pool.query(
        `SELECT COUNT(*)::int AS total FROM public.users${role ? ' WHERE role = $1' : ''}`,
        role ? [role] : []
      )
      : pool.query(
        'SELECT COUNT(*)::int AS total FROM public.users WHERE id = $1',
        [req.user!.id]
      )
  ]);

  const total = Number(countResult.rows[0].total);

  res.json({
    users: usersResult.rows,
    pagination: {
      page: resultPage,
      limit: resultLimit,
      total,
      totalPages: Math.ceil(total / resultLimit)
    }
  });
}
