ALTER TABLE public.notification_log
  DROP CONSTRAINT IF EXISTS notification_log_kind_check;

ALTER TABLE public.notification_log
  ADD CONSTRAINT notification_log_kind_check CHECK (kind IN (
    'evaluate_reminder',
    'plan_draft_reminder',
    'readiness_digest',
    'test',
    'upcoming_training',
    'evaluate_followup',
    'survey_not_sent',
    'survey_low_response',
    'signals_digest',
    'coordinator_daily',
    'coordinator_weekly',
    'announcement'
  ));