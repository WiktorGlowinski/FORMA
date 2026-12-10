BEGIN;

GRANT SELECT ON TABLE public.training_reviewers, public.evaluation_reviews TO authenticated;

DROP POLICY IF EXISTS "Coordinators read assigned training reviewers" ON public.training_reviewers;
CREATE POLICY "Coordinators read assigned training reviewers"
  ON public.training_reviewers
  FOR SELECT
  TO authenticated
  USING (
    club_id = get_auth_club_id()
    AND get_auth_role() = 'coordinator'::user_role
    AND EXISTS (
      SELECT 1
      FROM public.trainings AS training
      JOIN public.team_coaches AS assignment
        ON assignment.team_id = training.team_id
        AND assignment.club_id = training.club_id
      WHERE training.id = training_reviewers.training_id
        AND training.club_id = training_reviewers.club_id
        AND assignment.coach_id = auth.uid()
        AND assignment.revoked_at IS NULL
    )
  );

DROP POLICY IF EXISTS "Coordinators read assigned evaluation reviews" ON public.evaluation_reviews;
CREATE POLICY "Coordinators read assigned evaluation reviews"
  ON public.evaluation_reviews
  FOR SELECT
  TO authenticated
  USING (
    club_id = get_auth_club_id()
    AND get_auth_role() = 'coordinator'::user_role
    AND EXISTS (
      SELECT 1
      FROM public.trainings AS training
      JOIN public.team_coaches AS assignment
        ON assignment.team_id = training.team_id
        AND assignment.club_id = training.club_id
      WHERE training.id = evaluation_reviews.training_id
        AND training.club_id = evaluation_reviews.club_id
        AND assignment.coach_id = auth.uid()
        AND assignment.revoked_at IS NULL
    )
  );

COMMIT;
