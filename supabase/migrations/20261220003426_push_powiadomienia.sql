CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE
    CHECK (char_length(endpoint) <= 1000 AND endpoint LIKE 'https://%'),
  p256dh text NOT NULL CHECK (char_length(p256dh) <= 200),
  auth text NOT NULL CHECK (char_length(auth) <= 100),
  user_agent text CHECK (char_length(user_agent) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz
);
CREATE INDEX push_subscriptions_user_id_idx
  ON public.push_subscriptions (user_id);

CREATE TABLE public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  evaluate_reminder boolean NOT NULL DEFAULT true,
  plan_draft_reminder boolean NOT NULL DEFAULT true,
  readiness_digest boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notification_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN (
    'evaluate_reminder', 'plan_draft_reminder', 'readiness_digest', 'test'
  )),
  ref_key text NOT NULL CHECK (char_length(ref_key) <= 100),
  sent_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, ref_key)
);
CREATE INDEX notification_log_user_kind_sent_at_idx
  ON public.notification_log (user_id, kind, sent_at DESC);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Own push subscriptions select"
  ON public.push_subscriptions FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Own push subscriptions delete"
  ON public.push_subscriptions FOR DELETE TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Own notification preferences select"
  ON public.notification_preferences FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Own notification preferences insert"
  ON public.notification_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "Own notification preferences update"
  ON public.notification_preferences FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.upsert_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_club_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Wymagane zalogowanie' USING ERRCODE = '42501';
  END IF;

  SELECT profile.club_id INTO v_club_id
  FROM public.profiles AS profile
  WHERE profile.id = v_user_id
    AND profile.is_active IS DISTINCT FROM false;

  IF NOT FOUND OR v_club_id IS NULL THEN
    RAISE EXCEPTION 'Brak aktywnego profilu klubu' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.push_subscriptions (
    user_id, club_id, endpoint, p256dh, auth, user_agent
  ) VALUES (
    v_user_id, v_club_id, p_endpoint, p_p256dh, p_auth, p_user_agent
  )
  ON CONFLICT (endpoint) DO UPDATE SET
    user_id = EXCLUDED.user_id,
    club_id = EXCLUDED.club_id,
    p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth,
    user_agent = EXCLUDED.user_agent,
    created_at = now(),
    last_success_at = NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.upsert_push_subscription(text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_push_subscription(text, text, text, text)
  TO authenticated;

CREATE TRIGGER tr_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

REVOKE ALL ON TABLE public.push_subscriptions,
  public.notification_preferences, public.notification_log
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.push_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.notification_preferences TO authenticated;
GRANT ALL ON TABLE public.push_subscriptions,
  public.notification_preferences, public.notification_log TO service_role;