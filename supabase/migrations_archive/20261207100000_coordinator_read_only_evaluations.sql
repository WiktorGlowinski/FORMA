BEGIN;

DROP POLICY IF EXISTS "Staff and assigned coaches insert evaluations" ON public.evaluations;
CREATE POLICY "Staff and assigned coaches insert evaluations"
  ON public.evaluations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND (
        get_auth_role() = 'club_admin'::user_role
        OR (
          club_id = get_auth_club_id()
          AND is_coach_of_training(training_id)
          AND evaluator_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS "Staff and assigned coaches update evaluations" ON public.evaluations;
CREATE POLICY "Staff and assigned coaches update evaluations"
  ON public.evaluations
  FOR UPDATE
  TO authenticated
  USING (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND (
        get_auth_role() = 'club_admin'::user_role
        OR (
          club_id = get_auth_club_id()
          AND is_coach_of_training(training_id)
          AND evaluator_id = auth.uid()
        )
      )
    )
  )
  WITH CHECK (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND (
        get_auth_role() = 'club_admin'::user_role
        OR (
          club_id = get_auth_club_id()
          AND is_coach_of_training(training_id)
          AND evaluator_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS "Staff and assigned coaches delete evaluations" ON public.evaluations;
CREATE POLICY "Staff and assigned coaches delete evaluations"
  ON public.evaluations
  FOR DELETE
  TO authenticated
  USING (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND (
        get_auth_role() = 'club_admin'::user_role
        OR (club_id = get_auth_club_id() AND is_coach_of_training(training_id))
      )
    )
  );

DROP POLICY IF EXISTS "Staff and assigned coaches manage surveys" ON public.post_training_surveys;
CREATE POLICY "Staff and assigned coaches insert surveys"
  ON public.post_training_surveys
  FOR INSERT
  TO authenticated
  WITH CHECK (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND get_auth_role() = 'club_admin'::user_role
    )
    OR (club_id = get_auth_club_id() AND is_coach_of_training(training_id))
  );
CREATE POLICY "Staff and assigned coaches update surveys"
  ON public.post_training_surveys
  FOR UPDATE
  TO authenticated
  USING (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND get_auth_role() = 'club_admin'::user_role
    )
    OR (club_id = get_auth_club_id() AND is_coach_of_training(training_id))
  )
  WITH CHECK (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND get_auth_role() = 'club_admin'::user_role
    )
    OR (club_id = get_auth_club_id() AND is_coach_of_training(training_id))
  );
CREATE POLICY "Staff and assigned coaches delete surveys"
  ON public.post_training_surveys
  FOR DELETE
  TO authenticated
  USING (
    get_auth_role() = 'master_admin'::user_role
    OR (
      club_id = get_auth_club_id()
      AND get_auth_role() = 'club_admin'::user_role
    )
    OR (club_id = get_auth_club_id() AND is_coach_of_training(training_id))
  );

COMMIT;
