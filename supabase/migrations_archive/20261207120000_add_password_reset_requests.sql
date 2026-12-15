BEGIN;

CREATE TABLE public.password_reset_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_hash text NOT NULL,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_password_reset_requests_email_created
  ON public.password_reset_requests (email_hash, created_at DESC);

CREATE INDEX idx_password_reset_requests_ip_created
  ON public.password_reset_requests (ip_hash, created_at DESC);

ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;

COMMIT;
