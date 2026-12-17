import type { Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/db.js';
import type { AuthenticatedRequest } from './authController.js';

const bookingIdSchema = z.object({
  id: z.union([z.string().uuid(), z.string().regex(/^[1-9]\d*$/)])
});

const createBookingSchema = z.object({
  provider_id: z.coerce.number().int().positive(),
  task_description: z.string().trim().min(2).max(2000),
  customer_phone: z
    .string()
    .trim()
    .min(7)
    .max(20)
    .regex(/^\+?[0-9][0-9\s()-]{6,18}$/, 'Enter a valid phone number.'),
  service_address: z.string().trim().min(5).max(500),
  // Whole-rupee amounts only; a floor of NPR 1 blocks free/negative
  // bookings, and the 10M cap is a sanity bound against data corruption.
  total_price: z.coerce.number().int().min(1).max(10_000_000),
  scheduled_at: z.string().datetime()
});

const bookingActionSchema = z.object({
  action: z.enum(['accept', 'decline', 'start', 'complete'])
});

const messageSchema = z.object({
  body: z.string().trim().min(1).max(2000)
});

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1500).default('')
});

function hasDatabaseErrorCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

const adminBookingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  status: z
    .enum(['all', 'pending', 'accepted', 'in_progress', 'completed', 'cancelled'])
    .default('all'),
  last24Hours: z.enum(['true', 'false']).default('false').transform((value) => value === 'true')
});

export async function createBooking(req: AuthenticatedRequest, res: Response): Promise<void> {
  const body = createBookingSchema.parse(req.body);
  const client = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;
    const provider = await client.query(
      `
      SELECT u.id, u.service_price_npr
      FROM public.users AS u
      JOIN public.provider_citizenship AS pc ON pc.user_id = u.id
      WHERE u.id = $1
        AND u.role = 'provider'
        AND u.is_email_verified = TRUE
        AND u.is_blocked = FALSE
        AND u.is_deleted = FALSE
        AND pc.verification_status = 'approved'
      FOR UPDATE OF u, pc
      `,
      [body.provider_id]
    );
    if (!provider.rowCount) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      res.status(409).json({ error: 'This provider is not currently accepting requests.' });
      return;
    }

    // Server-side price sanity check: when the provider has published a base
    // rate, the booked total may not be below it and is capped at 100x the
    // base rate (travel, scope and parts add-ons are legitimate).
    const providerBasePrice = Number(provider.rows[0].service_price_npr);
    if (Number.isFinite(providerBasePrice) && providerBasePrice > 0) {
      if (body.total_price < providerBasePrice) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        res.status(400).json({
          error: `The total price cannot be lower than this provider's base rate of NPR ${providerBasePrice.toLocaleString('en-IN')}.`
        });
        return;
      }
      if (body.total_price > providerBasePrice * 100) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        res.status(400).json({ error: 'The total price is outside the accepted range for this provider.' });
        return;
      }
    }

    // Scheduling bounds: no long-past dates, and nothing more than a year out.
    const scheduled = new Date(body.scheduled_at);
    if (
      Number.isNaN(scheduled.getTime()) ||
      scheduled.getTime() < Date.now() - 60_000 ||
      scheduled.getTime() > Date.now() + 366 * 24 * 60 * 60_000
    ) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      res.status(400).json({ error: 'The scheduled time must be in the future (within the next year).' });
      return;
    }

    const result = await client.query(
      `
      INSERT INTO public.bookings (
        taker_id, provider_id, total_price, task_description, customer_phone,
        service_address, status, scheduled_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7)
      RETURNING id, taker_id, provider_id, total_price, task_description,
        customer_phone, service_address, scheduled_at, status, created_at,
        booking_reference_number::integer AS booking_reference_number
      `,
      [
        req.user!.id,
        body.provider_id,
        body.total_price,
        body.task_description,
        body.customer_phone,
        body.service_address,
        body.scheduled_at
      ]
    );
    await client.query('COMMIT');
    transactionStarted = false;
    res.status(201).json({ booking: result.rows[0] });
  } catch (error) {
    if (transactionStarted) await client.query('ROLLBACK');
    if (hasDatabaseErrorCode(error, '2200H')) {
      res.status(503).json({
        error: 'Booking code capacity has been reached. Please contact support.'
      });
      return;
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function getTakerBookings(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await pool.query(
    `
    SELECT
      b.id,
      b.booking_reference_number::integer AS booking_reference_number,
      COALESCE(
        NULLIF(to_jsonb(b)->>'title', ''),
        NULLIF(
          LEFT(
            BTRIM(COALESCE(to_jsonb(b)->>'task_description', to_jsonb(b)->>'description', '')),
            80
          ),
          ''
        ),
        'Service request'
      ) AS title,
      COALESCE(
        NULLIF(to_jsonb(b)->>'task_description', ''),
        NULLIF(to_jsonb(b)->>'description', ''),
        ''
      ) AS task_description,
      NULLIF(
        COALESCE(
          to_jsonb(b)->>'total_price',
          to_jsonb(b)->>'price',
          to_jsonb(b)->>'budget'
        ),
        ''
      ) AS total_price,
      b.status,
      b.scheduled_at,
      b.created_at,
      p.id AS provider_id,
      EXISTS (
        SELECT 1
        FROM public.provider_reviews AS review
        WHERE review.booking_id = b.id
      ) AS has_review,
      (hidden.user_id IS NOT NULL) AS is_hidden,
      (
        b.status = 'completed' AND
        COALESCE(b.completed_at, b.updated_at, b.created_at) <= NOW() - INTERVAL '24 hours'
      ) AS chat_expired,
      COALESCE(NULLIF(p.name, ''), 'Service provider') AS provider_name,
      p.profile_pic AS provider_profile_pic,
      p.location AS provider_location
    FROM public.bookings AS b
    JOIN public.users AS p ON p.id = b.provider_id
    LEFT JOIN public.booking_conversation_hides AS hidden
      ON hidden.booking_id = b.id AND hidden.user_id = $1
    WHERE COALESCE(to_jsonb(b)->>'customer_id', to_jsonb(b)->>'taker_id') = $1::text
    ORDER BY b.created_at DESC
    `,
    [req.user!.id]
  );
  res.json({ bookings: result.rows });
}

export async function getAdminBookings(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { page, limit, status, last24Hours } = adminBookingsQuerySchema.parse(req.query);
  const offset = (page - 1) * limit;
  const [bookingsResult, countResult, last24HoursResult] = await Promise.all([
    pool.query(
      `
      SELECT
        b.id::text AS id,
        b.booking_reference_number::integer AS booking_reference_number,
        COALESCE(
          NULLIF(to_jsonb(b)->>'title', ''),
          NULLIF(
            LEFT(
              BTRIM(COALESCE(to_jsonb(b)->>'task_description', to_jsonb(b)->>'description', '')),
              80
            ),
            ''
          ),
          'Service request'
        ) AS title,
        COALESCE(
          NULLIF(to_jsonb(b)->>'task_description', ''),
          NULLIF(to_jsonb(b)->>'description', ''),
          ''
        ) AS description,
        NULLIF(
          COALESCE(
            to_jsonb(b)->>'total_price',
            to_jsonb(b)->>'price',
            to_jsonb(b)->>'budget'
          ),
          ''
        ) AS total_price,
        NULLIF(to_jsonb(b)->>'location', '') AS location,
        NULLIF(to_jsonb(b)->>'service_address', '') AS service_address,
        NULLIF(to_jsonb(b)->>'customer_phone', '') AS customer_phone,
        b.status,
        b.scheduled_at,
        b.created_at,
        COALESCE(NULLIF(provider.name, ''), provider.email, 'Unknown provider') AS provider_name,
        COALESCE(provider.email, '') AS provider_email,
        COALESCE(NULLIF(customer.name, ''), customer.email, 'Unknown customer') AS customer_name,
        COALESCE(customer.email, '') AS customer_email
      FROM public.bookings AS b
      JOIN public.users AS provider ON provider.id = b.provider_id
      LEFT JOIN public.users AS customer
        ON customer.id::text = COALESCE(
          NULLIF(to_jsonb(b)->>'customer_id', ''),
          NULLIF(to_jsonb(b)->>'taker_id', '')
        )
      WHERE
        ($3::text = 'all' OR
          ($3::text = 'cancelled' AND b.status IN ('declined', 'cancelled', 'canceled')) OR
          b.status = $3::text)
        AND (NOT $4::boolean OR b.created_at >= NOW() - INTERVAL '24 hours')
      ORDER BY b.created_at DESC, b.id DESC
      LIMIT $1 OFFSET $2
      `,
      [limit, offset, status, last24Hours]
    ),
    pool.query<{ total: number }>(
      `
      SELECT COUNT(*)::int AS total
      FROM public.bookings AS b
      WHERE
        ($1::text = 'all' OR
          ($1::text = 'cancelled' AND b.status IN ('declined', 'cancelled', 'canceled')) OR
          b.status = $1::text)
        AND (NOT $2::boolean OR b.created_at >= NOW() - INTERVAL '24 hours')
      `,
      [status, last24Hours]
    ),
    pool.query(
      `
      SELECT
        COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
        COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
        COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
        COUNT(*) FILTER (WHERE status IN ('declined', 'cancelled', 'canceled'))::int AS cancelled
      FROM public.bookings
      WHERE created_at >= NOW() - INTERVAL '24 hours'
      `
    )
  ]);
  const total = countResult.rows[0].total;

  res.json({
    bookings: bookingsResult.rows,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    },
    last24Hours: last24HoursResult.rows[0]
  });
}

export async function getProviderBookings(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await pool.query(
    `
    SELECT
      b.id,
      c.id AS customer_id,
      b.booking_reference_number::integer AS booking_reference_number,
      COALESCE(
        NULLIF(to_jsonb(b)->>'title', ''),
        NULLIF(
          LEFT(
            BTRIM(COALESCE(to_jsonb(b)->>'task_description', to_jsonb(b)->>'description', '')),
            80
          ),
          ''
        ),
        'Service request'
      ) AS title,
      COALESCE(
        NULLIF(to_jsonb(b)->>'description', ''),
        to_jsonb(b)->>'task_description',
        ''
      ) AS description,
      NULLIF(
        COALESCE(
          to_jsonb(b)->>'total_price',
          to_jsonb(b)->>'price',
          to_jsonb(b)->>'budget'
        ),
        ''
      ) AS budget,
      COALESCE(NULLIF(to_jsonb(b)->>'location', ''), c.location, '') AS location,
      c.location AS customer_location,
      c.profile_pic AS customer_profile_pic,
      CASE
        WHEN b.status = 'pending' THEN NULL
        ELSE to_jsonb(b)->>'service_address'
      END AS service_address,
      CASE
        WHEN b.status = 'pending' THEN NULL
        ELSE to_jsonb(b)->>'customer_phone'
      END AS customer_phone,
      b.scheduled_at,
      b.status,
      b.created_at,
      to_jsonb(b)->>'accepted_at' AS accepted_at,
      to_jsonb(b)->>'completed_at' AS completed_at,
      EXISTS (
        SELECT 1
        FROM public.booking_conversation_hides AS hidden
        WHERE hidden.booking_id = b.id AND hidden.user_id = $1
      ) AS is_hidden,
      (
        b.status = 'completed' AND
        COALESCE(b.completed_at, b.updated_at, b.created_at) <= NOW() - INTERVAL '24 hours'
      ) AS chat_expired,
      COALESCE(NULLIF(c.name, ''), c.email, 'Customer') AS customer_name,
      COALESCE(c.email, '') AS customer_email,
      review.rating,
      review.comment AS review_comment,
      review.created_at AS review_created_at
    FROM public.bookings AS b
    LEFT JOIN public.users AS c
      ON c.id::text = COALESCE(
        to_jsonb(b)->>'customer_id',
        to_jsonb(b)->>'taker_id'
      )
    LEFT JOIN public.provider_reviews AS review ON review.booking_id = b.id
    WHERE b.provider_id = $1
      AND b.status = ANY($2::text[])
    ORDER BY
      CASE b.status
        WHEN 'pending' THEN 0
        WHEN 'accepted' THEN 1
        WHEN 'in_progress' THEN 1
        ELSE 2
      END,
      b.created_at DESC
    `,
    [req.user!.id, ['pending', 'accepted', 'in_progress', 'completed', 'declined', 'cancelled']]
  );
  res.json({ bookings: result.rows });
}

export async function updateProviderBooking(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { id } = bookingIdSchema.parse(req.params);
  const { action } = bookingActionSchema.parse(req.body);

  // Allowed status transition graph:
  //   pending   --accept-->  accepted
  //   pending   --decline--> declined
  //   accepted  --start-->   in_progress
  //   accepted  --complete--> completed
  //   in_progress --complete--> completed
  const transitionByAction: Record<
    'accept' | 'decline' | 'start' | 'complete',
    { next: string; from: string[] }
  > = {
    accept: { next: 'accepted', from: ['pending'] },
    decline: { next: 'declined', from: ['pending'] },
    start: { next: 'in_progress', from: ['accepted'] },
    complete: { next: 'completed', from: ['accepted', 'in_progress'] }
  };
  const { next: nextStatus, from: allowedStatuses } = transitionByAction[action];

  const result = await pool.query(
    `
    UPDATE public.bookings
    SET
      status = $3::text,
      accepted_at = CASE WHEN $3::text = 'accepted' THEN NOW() ELSE accepted_at END,
      completed_at = CASE WHEN $3::text = 'completed' THEN NOW() ELSE completed_at END,
      updated_at = NOW()
    WHERE id = $1 AND provider_id = $2 AND status = ANY($4::text[])
    RETURNING id, status, accepted_at, completed_at, updated_at
    `,
    [id, req.user!.id, nextStatus, allowedStatuses]
  );
  if (!result.rowCount) {
    res.status(409).json({ error: 'The booking is not available for this action.' });
    return;
  }
  res.json({ booking: result.rows[0] });
}

async function getVisibleBooking(
  bookingId: string,
  userId: number,
  role: 'provider' | 'taker'
): Promise<{ id: string; status: string; chat_expired: boolean } | null> {
  const result = await pool.query<{ id: string; status: string; chat_expired: boolean }>(
    `
    SELECT
      b.id::text AS id,
      b.status,
      (
        b.status = 'completed' AND
        COALESCE(b.completed_at, b.updated_at, b.created_at) <= NOW() - INTERVAL '24 hours'
      ) AS chat_expired
    FROM public.bookings AS b
    WHERE b.id = $1
      AND (
        ($3 = 'provider' AND b.provider_id = $2)
        OR (
          $3 = 'taker'
          AND COALESCE(to_jsonb(b)->>'customer_id', to_jsonb(b)->>'taker_id') = $2::text
        )
      )
    `,
    [bookingId, userId, role]
  );
  return result.rows[0] ?? null;
}

export async function hideBookingConversation(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { id } = bookingIdSchema.parse(req.params);
  const role = req.user!.role;
  if (role !== 'provider' && role !== 'taker') {
    res.status(403).json({ error: 'Only booking participants can hide a conversation.' });
    return;
  }
  const booking = await getVisibleBooking(id, req.user!.id, role);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  await pool.query(
    `
    INSERT INTO public.booking_conversation_hides (booking_id, user_id)
    SELECT related.id, $2
    FROM public.bookings AS selected
    JOIN public.bookings AS related
      ON related.provider_id = selected.provider_id
      AND COALESCE(
        to_jsonb(related)->>'customer_id',
        to_jsonb(related)->>'taker_id'
      ) = COALESCE(
        to_jsonb(selected)->>'customer_id',
        to_jsonb(selected)->>'taker_id'
      )
    WHERE selected.id = $1
    ON CONFLICT (booking_id, user_id) DO NOTHING
    `,
    [id, req.user!.id]
  );
  res.json({ hidden: true });
}

export async function getBookingMessages(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { id } = bookingIdSchema.parse(req.params);
  const booking = await getVisibleBooking(id, req.user!.id, req.user!.role as 'provider' | 'taker');
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.chat_expired) {
    res.status(410).json({ error: 'This chat expired 24 hours after task completion.' });
    return;
  }
  if (!['accepted', 'in_progress', 'completed'].includes(booking.status)) {
    res.status(409).json({ error: 'Messages are available after a request is accepted.' });
    return;
  }

  const result = await pool.query(
    `
    SELECT m.id, m.body, m.created_at, m.sender_id,
      COALESCE(NULLIF(u.name, ''), u.email) AS sender_name
    FROM (
      WITH conversation_bookings AS (
        SELECT related.id
        FROM public.bookings AS selected
        JOIN public.bookings AS related
          ON related.provider_id = selected.provider_id
          AND COALESCE(
            to_jsonb(related)->>'customer_id',
            to_jsonb(related)->>'taker_id'
          ) = COALESCE(
            to_jsonb(selected)->>'customer_id',
            to_jsonb(selected)->>'taker_id'
          )
        WHERE selected.id = $1
          AND (
            related.status IN ('accepted', 'in_progress')
            OR (
              related.status = 'completed'
              AND COALESCE(related.completed_at, related.updated_at, related.created_at)
                > NOW() - INTERVAL '24 hours'
            )
          )
      )
      SELECT 'legacy-' || message.id::text AS id, message.message_text AS body,
        message.created_at, message.sender_id
      FROM public.messages AS message
      JOIN conversation_bookings AS booking ON booking.id = message.booking_id
      UNION ALL
      SELECT 'booking-' || message.id::text AS id, message.body,
        message.created_at, message.sender_id
      FROM public.booking_messages AS message
      JOIN conversation_bookings AS booking ON booking.id = message.booking_id
    ) AS m
    JOIN public.users AS u ON u.id = m.sender_id
    ORDER BY m.created_at ASC, m.id ASC
    `,
    [id]
  );
  res.json({ messages: result.rows });
}

export async function sendBookingMessage(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { id } = bookingIdSchema.parse(req.params);
  const { body } = messageSchema.parse(req.body);
  const booking = await getVisibleBooking(id, req.user!.id, req.user!.role as 'provider' | 'taker');
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.chat_expired) {
    res.status(410).json({ error: 'This chat expired 24 hours after task completion.' });
    return;
  }
  if (!['accepted', 'in_progress', 'completed'].includes(booking.status)) {
    res.status(409).json({ error: 'Messages are available after a request is accepted.' });
    return;
  }

  const result = await pool.query(
    `
    INSERT INTO public.messages (sender_id, receiver_id, booking_id, message_text)
    SELECT
      $2,
      CASE
        WHEN b.provider_id = $2 THEN
          COALESCE(
            NULLIF(to_jsonb(b)->>'customer_id', ''),
            NULLIF(to_jsonb(b)->>'taker_id', '')
          )::integer
        ELSE b.provider_id
      END,
      b.id,
      $3
    FROM public.bookings AS b
    WHERE b.id = $1
      AND b.status = ANY($4::text[])
      AND (
        b.status <> 'completed' OR
        COALESCE(b.completed_at, b.updated_at, b.created_at) > NOW() - INTERVAL '24 hours'
      )
      AND (
        ($5 = 'provider' AND b.provider_id = $2)
        OR (
          $5 = 'taker'
          AND COALESCE(to_jsonb(b)->>'customer_id', to_jsonb(b)->>'taker_id') = $2::text
        )
      )
    RETURNING id::text AS id, message_text AS body, created_at, sender_id
    `,
    [id, req.user!.id, body, ['accepted', 'in_progress', 'completed'], req.user!.role]
  );
  if (!result.rowCount) {
    res.status(409).json({ error: 'Messages are unavailable for this booking.' });
    return;
  }
  res.status(201).json({ message: result.rows[0] });
}

export async function getProviderReviews(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const [reviewsResult, summaryResult] = await Promise.all([
    pool.query(
      `
      SELECT r.id, r.rating, r.comment, r.created_at,
        COALESCE(NULLIF(c.name, ''), c.email) AS customer_name,
        c.profile_pic AS customer_profile_pic,
        COALESCE(
          NULLIF(to_jsonb(b)->>'title', ''),
          NULLIF(to_jsonb(b)->>'task_description', ''),
          'Service request'
        ) AS booking_title
      FROM public.provider_reviews AS r
      JOIN public.users AS c ON c.id = r.customer_id
      JOIN public.bookings AS b ON b.id = r.booking_id
      WHERE r.provider_id = $1
      ORDER BY r.created_at DESC, r.id DESC
      `,
      [req.user!.id]
    ),
    pool.query<{ average_rating: string | null; total_reviews: string }>(
      `
      SELECT COALESCE(AVG(rating), 0)::text AS average_rating, COUNT(*)::text AS total_reviews
      FROM public.provider_reviews
      WHERE provider_id = $1
      `,
      [req.user!.id]
    )
  ]);
  res.json({
    reviews: reviewsResult.rows,
    average_rating: Number(summaryResult.rows[0].average_rating ?? 0),
    total_reviews: Number(summaryResult.rows[0].total_reviews)
  });
}

export async function createBookingReview(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { id } = bookingIdSchema.parse(req.params);
  const review = reviewSchema.parse(req.body);
  const result = await pool.query(
    `
    INSERT INTO public.provider_reviews (booking_id, provider_id, customer_id, rating, comment)
    SELECT
      b.id,
      b.provider_id,
      COALESCE(
        NULLIF(to_jsonb(b)->>'customer_id', ''),
        NULLIF(to_jsonb(b)->>'taker_id', '')
      )::integer,
      $3,
      $4
    FROM public.bookings AS b
    WHERE b.id = $1
      AND COALESCE(to_jsonb(b)->>'customer_id', to_jsonb(b)->>'taker_id') = $2::text
      AND b.status = 'completed'
    ON CONFLICT (booking_id) DO NOTHING
    RETURNING id, booking_id, rating, comment, created_at
    `,
    [id, req.user!.id, review.rating, review.comment]
  );
  if (!result.rowCount) {
    const booking = await pool.query<{ status: string | null }>(
      `
      SELECT b.status::text AS status
      FROM public.bookings AS b
      WHERE b.id = $1
        AND COALESCE(to_jsonb(b)->>'customer_id', to_jsonb(b)->>'taker_id') = $2::text
      `,
      [id, req.user!.id]
    );
    const existing = await pool.query(
      'SELECT 1 FROM public.provider_reviews WHERE booking_id = $1',
      [id]
    );
    if (booking.rowCount && booking.rows[0].status === 'completed' && existing.rowCount) {
      res.status(409).json({ error: 'A review has already been submitted for this booking.' });
      return;
    }
    res.status(404).json({ error: 'Completed booking not found.' });
    return;
  }
  res.status(201).json({ review: result.rows[0] });
}