DO $migration$
DECLARE
  user_id_type TEXT;
  booking_id_type TEXT;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod)
  INTO STRICT user_id_type
  FROM pg_attribute AS a
  WHERE a.attrelid = 'public.users'::regclass
    AND a.attname = 'id'
    AND NOT a.attisdropped;

  SELECT format_type(a.atttypid, a.atttypmod)
  INTO STRICT booking_id_type
  FROM pg_attribute AS a
  WHERE a.attrelid = 'public.bookings'::regclass
    AND a.attname = 'id'
    AND NOT a.attisdropped;

  EXECUTE format(
    $create$
      CREATE TABLE IF NOT EXISTS public.notifications (
        id BIGSERIAL PRIMARY KEY,
        recipient_id %s NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        booking_id %s REFERENCES public.bookings(id) ON DELETE CASCADE,
        event_type TEXT NOT NULL CHECK (
          event_type IN ('booking_request', 'booking_status', 'message')
        ),
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        read_at TIMESTAMPTZ
      )
    $create$,
    user_id_type,
    booking_id_type
  );
END
$migration$;

CREATE INDEX IF NOT EXISTS notifications_recipient_created_idx
  ON public.notifications (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_unread_recipient_idx
  ON public.notifications (recipient_id)
  WHERE read_at IS NULL;

CREATE OR REPLACE FUNCTION public.notify_booking_request()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.notifications (
    recipient_id, booking_id, event_type, title, body
  )
  VALUES (
    NEW.provider_id,
    NEW.id,
    'booking_request',
    'New task request',
    LEFT(
      COALESCE(
        NULLIF(to_jsonb(NEW)->>'task_description', ''),
        NULLIF(to_jsonb(NEW)->>'title', ''),
        'A customer requested your service.'
      ),
      160
    )
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_booking_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  taker_user_id public.users.id%TYPE;
  notification_body TEXT;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  notification_body := CASE NEW.status
    WHEN 'accepted' THEN 'Your service request was accepted.'
    WHEN 'declined' THEN 'Your service request was declined.'
    WHEN 'in_progress' THEN 'Your task is now in progress.'
    WHEN 'completed' THEN 'Your task has been completed.'
    WHEN 'cancelled' THEN 'Your task was cancelled.'
    WHEN 'canceled' THEN 'Your task was cancelled.'
    ELSE NULL
  END;
  IF notification_body IS NULL THEN
    RETURN NEW;
  END IF;

  taker_user_id := COALESCE(
    to_jsonb(NEW)->>'taker_id',
    to_jsonb(NEW)->>'customer_id'
  );

  INSERT INTO public.notifications (
    recipient_id, booking_id, event_type, title, body
  )
  VALUES (
    taker_user_id,
    NEW.id,
    'booking_status',
    CASE NEW.status
      WHEN 'accepted' THEN 'Request accepted'
      WHEN 'declined' THEN 'Request declined'
      WHEN 'in_progress' THEN 'Task started'
      WHEN 'completed' THEN 'Task completed'
      ELSE 'Task cancelled'
    END,
    notification_body
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_new_message()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.notifications (
    recipient_id, booking_id, event_type, title, body
  )
  VALUES (
    NEW.receiver_id,
    NEW.booking_id,
    'message',
    'New message',
    LEFT(NEW.message_text, 160)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_notify_request ON public.bookings;
CREATE TRIGGER bookings_notify_request
AFTER INSERT ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.notify_booking_request();

DROP TRIGGER IF EXISTS bookings_notify_status_change ON public.bookings;
CREATE TRIGGER bookings_notify_status_change
AFTER UPDATE OF status ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.notify_booking_status_change();

DROP TRIGGER IF EXISTS messages_notify_receiver ON public.messages;
CREATE TRIGGER messages_notify_receiver
AFTER INSERT ON public.messages
FOR EACH ROW
EXECUTE FUNCTION public.notify_new_message();
