ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS notification_sent_at timestamptz;

COMMENT ON COLUMN public.announcements.notification_sent_at IS
  'Set when the announcement notification (push + in-app) was dispatched. NULL means pending.';