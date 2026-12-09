BEGIN;

CREATE TABLE public.training_reviewers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  training_id uuid NOT NULL REFERENCES public.trainings(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (training_id, reviewer_id)
);

CREATE TABLE public.evaluation_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  training_id uuid NOT NULL REFERENCES public.trainings(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score public.evaluation_score NOT NULL,
  comment text NULL CHECK (char_length(comment) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (training_id, player_id, reviewer_id)
);

CREATE INDEX idx_training_reviewers_training_id
  ON public.training_reviewers (training_id);

CREATE INDEX idx_evaluation_reviews_training_id
  ON public.evaluation_reviews (training_id);

ALTER TABLE public.training_reviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff and assigned coaches read training reviewers"
  ON public.training_reviewers
  FOR SELECT
  TO authenticated
  USING (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND get_auth_role() IN ('club_admin'::user_role, 'coordinator'::user_role)
    )
    OR (club_id = get_auth_club_id() AND is_coach_of_training(training_id))
  );

CREATE POLICY "Reviewers insert own training reviewer"
  ON public.training_reviewers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    club_id = get_auth_club_id()
    AND reviewer_id = auth.uid()
  );

CREATE POLICY "Reviewers update own training reviewer"
  ON public.training_reviewers
  FOR UPDATE
  TO authenticated
  USING (
    club_id = get_auth_club_id()
    AND reviewer_id = auth.uid()
  )
  WITH CHECK (
    club_id = get_auth_club_id()
    AND reviewer_id = auth.uid()
  );

CREATE POLICY "Reviewers delete own training reviewer"
  ON public.training_reviewers
  FOR DELETE
  TO authenticated
  USING (
    club_id = get_auth_club_id()
    AND reviewer_id = auth.uid()
  );

CREATE POLICY "Staff and assigned coaches read evaluation reviews"
  ON public.evaluation_reviews
  FOR SELECT
  TO authenticated
  USING (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND get_auth_role() IN ('club_admin'::user_role, 'coordinator'::user_role)
    )
    OR (club_id = get_auth_club_id() AND is_coach_of_training(training_id))
  );

CREATE POLICY "Reviewers insert own evaluation reviews"
  ON public.evaluation_reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    club_id = get_auth_club_id()
    AND reviewer_id = auth.uid()
  );

CREATE POLICY "Reviewers update own evaluation reviews"
  ON public.evaluation_reviews
  FOR UPDATE
  TO authenticated
  USING (
    club_id = get_auth_club_id()
    AND reviewer_id = auth.uid()
  )
  WITH CHECK (
    club_id = get_auth_club_id()
    AND reviewer_id = auth.uid()
  );

CREATE POLICY "Reviewers delete own evaluation reviews"
  ON public.evaluation_reviews
  FOR DELETE
  TO authenticated
  USING (
    club_id = get_auth_club_id()
    AND reviewer_id = auth.uid()
  );

DROP TRIGGER IF EXISTS audit_evaluation_reviews_changes ON public.evaluation_reviews;
CREATE TRIGGER audit_evaluation_reviews_changes
AFTER INSERT OR UPDATE OR DELETE ON public.evaluation_reviews
FOR EACH ROW EXECUTE FUNCTION public.audit_business_record_change();

COMMIT;
