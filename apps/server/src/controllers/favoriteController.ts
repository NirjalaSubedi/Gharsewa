import type { Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/db.js';
import type { AuthenticatedRequest } from './authController.js';

const providerIdParamsSchema = z.object({
  providerId: z.coerce.number().int().positive()
});

export async function getFavoriteProviders(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await pool.query(
    `
    SELECT
      provider.id,
      COALESCE(NULLIF(provider.name, ''), 'Service provider') AS name,
      category.name AS category_name,
      provider.location,
      provider.profile_pic,
      provider.service_price_npr,
      review_stats.average_rating,
      review_stats.total_reviews,
      NULL::double precision AS distance_km
    FROM public.provider_favorites AS favorite
    JOIN public.users AS provider ON provider.id = favorite.provider_id
    JOIN public.provider_citizenship AS citizenship
      ON citizenship.user_id = provider.id
      AND citizenship.verification_status = 'approved'
    JOIN public.categories AS category
      ON category.id = provider.category_id
      AND category.is_active = TRUE
    LEFT JOIN LATERAL (
      SELECT
        COALESCE(AVG(review.rating), 0)::double precision AS average_rating,
        COUNT(*)::int AS total_reviews
      FROM public.provider_reviews AS review
      WHERE review.provider_id = provider.id
    ) AS review_stats ON TRUE
    WHERE favorite.taker_id = $1
      AND provider.role = 'provider'
      AND provider.is_email_verified = TRUE
      AND provider.is_blocked = FALSE
      AND provider.is_deleted = FALSE
    ORDER BY favorite.created_at DESC, provider.id
    `,
    [req.user!.id]
  );

  res.json({ providers: result.rows });
}

export async function addFavoriteProvider(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { providerId } = providerIdParamsSchema.parse(req.params);
  const provider = await pool.query(
    `
    SELECT provider.id
    FROM public.users AS provider
    JOIN public.provider_citizenship AS citizenship
      ON citizenship.user_id = provider.id
      AND citizenship.verification_status = 'approved'
    JOIN public.categories AS category
      ON category.id = provider.category_id
      AND category.is_active = TRUE
    WHERE provider.id = $1
      AND provider.role = 'provider'
      AND provider.is_email_verified = TRUE
      AND provider.is_blocked = FALSE
      AND provider.is_deleted = FALSE
    `,
    [providerId]
  );

  if (!provider.rowCount) {
    res.status(404).json({ error: 'This verified provider is not available.' });
    return;
  }

  await pool.query(
    `
    INSERT INTO public.provider_favorites (taker_id, provider_id)
    VALUES ($1, $2)
    ON CONFLICT (taker_id, provider_id) DO NOTHING
    `,
    [req.user!.id, providerId]
  );
  res.status(204).end();
}

export async function removeFavoriteProvider(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { providerId } = providerIdParamsSchema.parse(req.params);
  await pool.query(
    'DELETE FROM public.provider_favorites WHERE taker_id = $1 AND provider_id = $2',
    [req.user!.id, providerId]
  );
  res.status(204).end();
}
