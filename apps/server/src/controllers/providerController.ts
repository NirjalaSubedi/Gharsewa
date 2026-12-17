import type { Request, Response } from 'express';
import { fileTypeFromBuffer } from 'file-type';
import { z } from 'zod';
import { pool } from '../config/db.js';
import { detectAllowedImage, SAFE_SERVABLE_IMAGE_MIME_TYPES } from '../services/imageValidation.js';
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
  ),
  service_price_npr: z.preprocess(
    (value) => (value === '' ? null : value),
    z.coerce.number().int().min(1).max(10_000_000).nullable().optional()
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

const providerSearchSchema = z
  .object({
    search: z.string().trim().max(160).optional().default(''),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    sort: z.enum(['relevance', 'recent', 'nearest']).optional().default('relevance'),
    limit: z.coerce.number().int().min(1).max(30).optional().default(30),
    offset: z.coerce.number().int().min(0).max(10000).optional().default(0),
    category_id: z.coerce.number().int().positive().optional()
  })
  .superRefine((query, context) => {
    if ((query.latitude === undefined) !== (query.longitude === undefined)) {
      context.addIssue({
        code: 'custom',
        path: [query.latitude === undefined ? 'latitude' : 'longitude'],
        message: 'Latitude and longitude must be provided together.'
      });
    }
  });

const providerSearchStopWords = new Set([
  'a',
  'an',
  'and',
  'for',
  'in',
  'me',
  'my',
  'near',
  'of',
  'the',
  'to',
  'with',
  'fix',
  'service',
  'services'
]);

const providerSearchAliases = [
  {
    pattern: /\b(?:plumb\w*|tap|taps|sink|leak\w*|pipe|water)\b/i,
    terms: ['plumber', 'plumbing', 'tap', 'sink', 'pipe', 'water']
  },
  {
    pattern: /\b(?:electric\w*|wiring|wire|light|fan)\b/i,
    terms: ['electrician', 'electrical', 'wiring', 'wire', 'light', 'fan']
  },
  {
    pattern: /\b(?:clean\w*|housekeep\w*|maid)\b/i,
    terms: ['cleaner', 'cleaning', 'housekeeping', 'maid']
  },
  {
    pattern: /\b(?:bridal|makeup|beauty|salon)\b/i,
    terms: ['bridal', 'makeup', 'beauty', 'salon']
  }
];

function getProviderSearchTerms(search: string): string[] {
  const normalizedSearch = search.toLocaleLowerCase();
  const words = normalizedSearch
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !providerSearchStopWords.has(word));
  const aliases = providerSearchAliases
    .filter((alias) => alias.pattern.test(normalizedSearch))
    .flatMap((alias) => alias.terms);
  return [...new Set([...words, ...aliases])].slice(0, 20);
}

function getUploadedFiles(req: AuthenticatedRequest): Record<string, Express.Multer.File[]> {
  return req.files && !Array.isArray(req.files) ? req.files : {};
}

function getUploadedImage(
  files: Record<string, Express.Multer.File[]>,
  fieldName: string
): Express.Multer.File | undefined {
  return files[fieldName]?.[0];
}

export async function searchPublicProviders(req: Request, res: Response): Promise<void> {
  const query = providerSearchSchema.parse(req.query);
  const searchTerms = getProviderSearchTerms(query.search);
  const result = await pool.query(
    `
    WITH provider_candidates AS (
      SELECT
        u.id,
        u.category_id,
        COALESCE(NULLIF(u.name, ''), 'Service provider') AS name,
        c.name AS category_name,
        u.location,
        u.profile_pic,
        u.service_price_npr,
        u.created_at AS joined_at,
        review_stats.average_rating,
        review_stats.total_reviews,
        CASE
          WHEN $2::double precision IS NOT NULL
            AND u.latitude IS NOT NULL
            AND u.longitude IS NOT NULL
          THEN 6371 * 2 * ASIN(SQRT(LEAST(
            1::double precision,
            POWER(SIN(RADIANS(u.latitude::double precision - $2::double precision) / 2), 2)
            + COS(RADIANS($2::double precision))
              * COS(RADIANS(u.latitude::double precision))
              * POWER(SIN(RADIANS(u.longitude::double precision - $3::double precision) / 2), 2)
          )))
          ELSE NULL
        END AS distance_km,
        CONCAT_WS(' ', u.name, c.name, c.description, u.location) AS search_text
      FROM public.users AS u
      JOIN public.provider_citizenship AS citizenship
        ON citizenship.user_id = u.id
        AND citizenship.verification_status = 'approved'
      JOIN public.categories AS c
        ON c.id = u.category_id
        AND c.is_active = TRUE
      LEFT JOIN LATERAL (
        SELECT
          COALESCE(AVG(reviews.rating), 0)::double precision AS average_rating,
          COUNT(*)::int AS total_reviews
        FROM public.provider_reviews AS reviews
        WHERE reviews.provider_id = u.id
      ) AS review_stats ON TRUE
      WHERE u.role = 'provider'
        AND u.is_email_verified = TRUE
        AND u.is_blocked = FALSE
        AND u.is_deleted = FALSE
    ),
    matched_providers AS (
      SELECT
        candidates.*,
        (
          SELECT COUNT(*)::int
          FROM unnest($1::text[]) AS query_terms(term)
          WHERE candidates.search_text ILIKE '%' || query_terms.term || '%'
        ) AS match_count
      FROM provider_candidates AS candidates
    )
    SELECT
      id,
      name,
      category_name,
      location,
      profile_pic,
      service_price_npr,
      average_rating,
      total_reviews,
      distance_km
    FROM matched_providers
    WHERE (cardinality($1::text[]) = 0 OR match_count > 0)
      AND ($6::integer IS NULL OR category_id = $6::integer)
    ORDER BY
      CASE
        WHEN $4::text = 'nearest' AND $2::double precision IS NOT NULL THEN distance_km
      END ASC NULLS LAST,
      CASE
        WHEN $4::text = 'recent' THEN joined_at
      END DESC NULLS LAST,
      CASE
        WHEN $4::text = 'relevance' AND $2::double precision IS NOT NULL THEN distance_km
      END ASC NULLS LAST,
      CASE
        WHEN $4::text = 'nearest' THEN joined_at
      END DESC NULLS LAST,
      match_count DESC,
      distance_km ASC NULLS LAST,
      average_rating DESC,
      total_reviews DESC,
      name ASC
    LIMIT $5::integer
    OFFSET $7::integer
    `,
    [
      searchTerms,
      query.latitude ?? null,
      query.longitude ?? null,
      query.sort,
      query.limit,
      query.category_id ?? null,
      query.offset
    ]
  );
  res.json({ providers: result.rows });
}

export async function getPublicProviderDetails(req: Request, res: Response): Promise<void> {
  const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(req.params);
  const existenceResult = await pool.query(
    `
    SELECT u.role, u.is_blocked, u.is_deleted, u.is_email_verified
    FROM public.users AS u
    WHERE u.id = $1
    `,
    [id]
  );
  if (!existenceResult.rowCount) {
    res.status(404).json({ error: 'Provider not found.' });
    return;
  }

  const userRow = existenceResult.rows[0];
  if (userRow.role !== 'provider' || userRow.is_blocked || userRow.is_deleted) {
    res.status(403).json({ error: 'This provider is currently unavailable.' });
    return;
  }

  const providerResult = await pool.query(
    `
    SELECT
      u.id,
      COALESCE(NULLIF(u.name, ''), 'Service provider') AS name,
      c.name AS category_name,
      c.description AS category_description,
      u.location,
      u.profile_pic,
      u.service_price_npr,
      pc.verification_status,
      review_stats.average_rating,
      review_stats.total_reviews,
      booking_stats.completed_work_count
    FROM public.users AS u
    JOIN public.provider_citizenship AS pc
      ON pc.user_id = u.id
      AND pc.verification_status = 'approved'
    JOIN public.categories AS c
      ON c.id = u.category_id
      AND c.is_active = TRUE
    LEFT JOIN LATERAL (
      SELECT
        COALESCE(AVG(reviews.rating), 0)::double precision AS average_rating,
        COUNT(*)::int AS total_reviews
      FROM public.provider_reviews AS reviews
      WHERE reviews.provider_id = u.id
    ) AS review_stats ON TRUE
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS completed_work_count
      FROM public.bookings
      WHERE provider_id = u.id
        AND status = 'completed'
    ) AS booking_stats ON TRUE
    WHERE u.id = $1
      AND u.role = 'provider'
      AND u.is_email_verified = TRUE
      AND u.is_blocked = FALSE
      AND u.is_deleted = FALSE
    `,
    [id]
  );
  if (!providerResult.rowCount) {
    res.status(403).json({ error: 'This provider is currently unavailable.' });
    return;
  }

  const reviewsResult = await pool.query(
    `
    SELECT
      reviews.id,
      reviews.rating,
      reviews.comment,
      reviews.created_at,
      COALESCE(NULLIF(customer.name, ''), 'Customer') AS customer_name,
      customer.profile_pic AS customer_profile_pic
    FROM public.provider_reviews AS reviews
    JOIN public.users AS customer ON customer.id = reviews.customer_id
    WHERE reviews.provider_id = $1
    ORDER BY reviews.created_at DESC, reviews.id DESC
    LIMIT 50
    `,
    [id]
  );
  res.json({ provider: providerResult.rows[0], reviews: reviewsResult.rows });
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
    let detectedType;
    try {
      detectedType = await detectAllowedImage(profilePhoto.buffer);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
      return;
    }
    const storedPhoto = await storeProfilePhoto(profilePhoto.buffer, detectedType.extension);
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
        longitude = CASE WHEN $6::boolean THEN $8 ELSE longitude END,
        service_price_npr = CASE WHEN $9::boolean THEN $10 ELSE service_price_npr END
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
        body.longitude ?? null,
        body.service_price_npr !== undefined,
        body.service_price_npr ?? null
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
      u.category_id, c.name AS category_name, u.service_price_npr,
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

  let frontType: Awaited<ReturnType<typeof detectAllowedImage>>;
  let backType: Awaited<ReturnType<typeof detectAllowedImage>>;
  try {
    [frontType, backType] = await Promise.all([
      detectAllowedImage(front.buffer),
      detectAllowedImage(back.buffer)
    ]);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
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
    const storedFront = await storeCitizenshipImage(front.buffer, frontType.extension);
    storedFiles.push(storedFront.path);
    const storedBack = await storeCitizenshipImage(back.buffer, backType.extension);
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
  if (!detectedType || !SAFE_SERVABLE_IMAGE_MIME_TYPES.has(detectedType.mime)) {
    res.status(500).json({ error: 'Stored citizenship image is invalid.' });
    return;
  }
  res.type(detectedType.mime).send(image);
}

export async function getProviderCount(_req: Request, res: Response) {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS count FROM public.users WHERE role = 'provider' AND is_deleted = FALSE`
  );
  const count = Number(result.rows[0]?.count ?? 0);
  res.json({ count });
}

export async function getRecentPublicReviews(_req: Request, res: Response) {
  const result = await pool.query(
    `
    SELECT
      r.id,
      r.rating,
      r.comment,
      r.created_at,
      c.id AS customer_id,
      COALESCE(NULLIF(c.name, ''), 'Customer') AS customer_name,
      c.profile_pic AS customer_profile_pic,
      p.id AS provider_id,
      COALESCE(NULLIF(p.name, ''), 'Provider') AS provider_name,
      p.profile_pic AS provider_photo,
      cat.name AS provider_category_name
    FROM public.provider_reviews AS r
    JOIN public.users AS c ON c.id = r.customer_id
    JOIN public.users AS p ON p.id = r.provider_id
    LEFT JOIN public.categories AS cat ON cat.id = p.category_id
    WHERE r.rating >= 4
    ORDER BY r.created_at DESC, r.id DESC
    LIMIT 6
    `,
    []
  );
  res.json({ reviews: result.rows });
}

