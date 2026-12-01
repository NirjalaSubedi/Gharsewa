import { pool } from '../config/db.js';

export async function deleteExpiredBookingMessages(): Promise<void> {
  const client = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;
    const result = await client.query<{
      has_legacy_messages: boolean;
      has_booking_messages: boolean;
    }>(`
      SELECT
        to_regclass('public.messages') IS NOT NULL AS has_legacy_messages,
        to_regclass('public.booking_messages') IS NOT NULL AS has_booking_messages
    `);
    const tables: string[] = [];
    if (result.rows[0].has_legacy_messages) tables.push('public.messages');
    if (result.rows[0].has_booking_messages) tables.push('public.booking_messages');

    for (const table of tables) {
      await client.query(
        `
        DELETE FROM ${table} AS message
        USING public.bookings AS booking
        WHERE message.booking_id = booking.id
          AND booking.status = 'completed'
          AND COALESCE(booking.completed_at, booking.updated_at, booking.created_at)
            <= NOW() - INTERVAL '24 hours'
        `
      );
    }

    await client.query('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
