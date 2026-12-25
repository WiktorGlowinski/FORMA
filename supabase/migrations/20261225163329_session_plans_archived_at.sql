-- Dodaje miękką archiwizację szablonów konspektów (session_plans z training_id IS NULL).
ALTER TABLE public.session_plans
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

ALTER TABLE public.session_plans
  DROP CONSTRAINT IF EXISTS session_plans_archived_template_only_check;

ALTER TABLE public.session_plans
  ADD CONSTRAINT session_plans_archived_template_only_check
  CHECK (archived_at IS NULL OR training_id IS NULL);

CREATE INDEX IF NOT EXISTS session_plans_club_active_template_idx
  ON public.session_plans (club_id)
  WHERE training_id IS NULL AND archived_at IS NULL;
