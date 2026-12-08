-- Allow Owner-direct Follow-ups and Site Visits (assigned_to = NULL means Owner Self)
ALTER TABLE public.follow_ups
  ALTER COLUMN assigned_to DROP NOT NULL;

ALTER TABLE public.site_visits
  ALTER COLUMN assigned_to DROP NOT NULL;
