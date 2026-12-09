import type { Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/db.js';
import type { AuthenticatedRequest } from './authController.js';

const notificationIdSchema = z.object({
  id: z.string().regex(/^[1-9]\d*$/)
});

export async function listNotifications(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const [notifications, unreadCount] = await Promise.all([
    pool.query(
      `
      SELECT
        id::text AS id,
        booking_id::text AS booking_id,
        event_type,
        title,
        body,
        created_at,
        read_at
      FROM public.notifications
      WHERE recipient_id = $1
      ORDER BY created_at DESC, id DESC
      LIMIT 30
      `,
      [req.user!.id]
    ),
    pool.query<{ unread_count: number }>(
      `
      SELECT COUNT(*)::int AS unread_count
      FROM public.notifications
      WHERE recipient_id = $1 AND read_at IS NULL
      `,
      [req.user!.id]
    )
  ]);

  res.json({
    notifications: notifications.rows,
    unread_count: unreadCount.rows[0].unread_count
  });
}

export async function markNotificationRead(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { id } = notificationIdSchema.parse(req.params);
  const result = await pool.query(
    `
    UPDATE public.notifications
    SET read_at = COALESCE(read_at, NOW())
    WHERE id = $1 AND recipient_id = $2
    RETURNING id::text AS id
    `,
    [id, req.user!.id]
  );
  if (!result.rowCount) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ id: result.rows[0].id });
}

export async function markAllNotificationsRead(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await pool.query(
    `
    UPDATE public.notifications
    SET read_at = NOW()
    WHERE recipient_id = $1 AND read_at IS NULL
    `,
    [req.user!.id]
  );
  res.json({ updated_count: result.rowCount ?? 0 });
}

export async function clearAllNotifications(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await pool.query(
    'DELETE FROM public.notifications WHERE recipient_id = $1',
    [req.user!.id]
  );
  res.json({ deleted_count: result.rowCount ?? 0 });
}
