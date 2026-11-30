import type { NextFunction, Response } from 'express';
import { pool } from '../config/db.js';
import type { AuthenticatedRequest } from '../controllers/authController.js';

export async function requireApprovedProvider(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await pool.query<{ verification_status: string | null }>(
      'SELECT verification_status FROM public.provider_citizenship WHERE user_id = $1',
      [req.user!.id]
    );
    if (result.rows[0]?.verification_status !== 'approved') {
      res.status(403).json({
        error: 'Provider approval is required for this action.',
        verification_status: result.rows[0]?.verification_status ?? 'pending'
      });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}
