BEGIN;

DROP POLICY IF EXISTS "Reviewers insert own training reviewer" ON public.training_reviewers;
DROP POLICY IF EXISTS "Reviewers update own training reviewer" ON public.training_reviewers;
DROP POLICY IF EXISTS "Reviewers delete own training reviewer" ON public.training_reviewers;

DROP POLICY IF EXISTS "Reviewers insert own evaluation reviews" ON public.evaluation_reviews;
DROP POLICY IF EXISTS "Reviewers update own evaluation reviews" ON public.evaluation_reviews;
DROP POLICY IF EXISTS "Reviewers delete own evaluation reviews" ON public.evaluation_reviews;

DROP POLICY IF EXISTS "Staff and assigned coaches read training reviewers" ON public.training_reviewers;
CREATE POLICY "Staff and assigned coaches read training reviewers"
  ON public.training_reviewers
  FOR SELECT
  TO authenticated
  USING (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND get_auth_role() = 'club_admin'::user_role
    )
    OR (
      club_id = get_auth_club_id()
      AND reviewer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Staff and assigned coaches read evaluation reviews" ON public.evaluation_reviews;
CREATE POLICY "Staff and assigned coaches read evaluation reviews"
  ON public.evaluation_reviews
  FOR SELECT
  TO authenticated
  USING (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND get_auth_role() = 'club_admin'::user_role
    )
    OR (
      club_id = get_auth_club_id()
      AND reviewer_id = auth.uid()
    )
  );

COMMIT;
