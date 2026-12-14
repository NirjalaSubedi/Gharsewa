import type { Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/db.js';
import type { AuthenticatedRequest } from './authController.js';

const providerIdSchema = z.object({
  providerId: z.coerce.number().int().positive()
});

const createProviderReportSchema = z.object({
  reason: z.string().trim().min(10).max(2000)
});

export async function createProviderReport(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { providerId } = providerIdSchema.parse(req.params);
  const { reason } = createProviderReportSchema.parse(req.body);
  const result = await pool.query<{ id: number }>(
    `
    INSERT INTO public.provider_reports (reporter_id, provider_id, reason)
    SELECT $1, users.id, $3
    FROM public.users
    WHERE users.id = $2
      AND users.role = 'provider'
      AND users.is_deleted = FALSE
    RETURNING id
    `,
    [req.user!.id, providerId, reason]
  );

  if (!result.rowCount) {
    res.status(404).json({ error: 'Provider not found' });
    return;
  }

  res.status(201).json({ report: result.rows[0] });
}

export async function listProviderReports(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await pool.query(
    `
    SELECT
      reports.id,
      reports.provider_id,
      COALESCE(NULLIF(provider.name, ''), 'Service provider') AS provider_name,
      provider.is_blocked AS provider_is_blocked,
      provider.is_deleted AS provider_is_deleted,
      COALESCE(NULLIF(reporter.name, ''), reporter.email) AS reporter_name,
      reporter.email AS reporter_email,
      reports.reason,
      reports.created_at
    FROM public.provider_reports AS reports
    JOIN public.users AS provider ON provider.id = reports.provider_id
    JOIN public.users AS reporter ON reporter.id = reports.reporter_id
    ORDER BY reports.created_at DESC, reports.id DESC
    LIMIT 50
    `
  );
  const countResult = await pool.query<{ total: number }>(
    'SELECT COUNT(*)::int AS total FROM public.provider_reports'
  );

  res.json({ reports: result.rows, total: countResult.rows[0].total });
}
