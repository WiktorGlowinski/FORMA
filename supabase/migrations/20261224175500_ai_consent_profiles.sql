-- Zgoda użytkownika na przekazywanie treści rozmowy do Google Gemini
-- oraz zawężenie nadmiarowych polityk RLS dla ról coordinator i club_admin.
-- NIE uruchamiaj db push --remote automatycznie; wdrożenie wykonuje człowiek po scaleniu PR.

-- 1. Kolumny zgody na AI w public.profiles (zapis wyłącznie przez akcję serwerową setAiConsentAction).
-- Nie dodajemy żadnej polityki UPDATE dla roli authenticated (RLS bez poszerzania uprawnień).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ai_consent_decision text
    CONSTRAINT profiles_ai_consent_decision_check
    CHECK (ai_consent_decision IN ('accepted', 'declined')),
  ADD COLUMN IF NOT EXISTS ai_consent_version integer
    CONSTRAINT profiles_ai_consent_version_check
    CHECK (ai_consent_version IS NULL OR ai_consent_version >= 1),
  ADD COLUMN IF NOT EXISTS ai_consent_at timestamptz;

COMMENT ON COLUMN public.profiles.ai_consent_decision IS
  'Decyzja użytkownika w sprawie zgody na Gemini: accepted albo declined.';
COMMENT ON COLUMN public.profiles.ai_consent_version IS
  'Wersja treści zgody na Gemini zaakceptowana lub odrzucona przez użytkownika.';
COMMENT ON COLUMN public.profiles.ai_consent_at IS
  'Znacznik czasu ostatniego zapisu decyzji o zgodzie na Gemini.';

-- 2. Zawężenie zapisu na player_team_history, seasons i team_coaches:
-- usunięcie roli coordinator (ma dostęp tylko do panelu /koordynator, nie zarządza klubem).
DROP POLICY IF EXISTS "Club admins manage player history" ON public.player_team_history;
CREATE POLICY "Club admins manage player history"
  ON public.player_team_history
  TO authenticated
  USING (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND (public.get_auth_role() = 'club_admin'::public.user_role)
    )
  )
  WITH CHECK (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND (public.get_auth_role() = 'club_admin'::public.user_role)
    )
  );

DROP POLICY IF EXISTS "Club admins manage seasons" ON public.seasons;
CREATE POLICY "Club admins manage seasons"
  ON public.seasons
  TO authenticated
  USING (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND (public.get_auth_role() = 'club_admin'::public.user_role)
    )
  )
  WITH CHECK (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND (public.get_auth_role() = 'club_admin'::public.user_role)
    )
  );

DROP POLICY IF EXISTS "Club admins manage team assignments" ON public.team_coaches;
CREATE POLICY "Club admins manage team assignments"
  ON public.team_coaches
  TO authenticated
  USING (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND (public.get_auth_role() = 'club_admin'::public.user_role)
    )
  )
  WITH CHECK (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND (public.get_auth_role() = 'club_admin'::public.user_role)
    )
  );

-- 3. Zawężenie zapisu na evaluations i post_training_surveys:
-- usunięcie roli club_admin z INSERT/UPDATE/DELETE (panel /admin nie wystawia ocen).
-- Polityki SELECT dla club_admin i coordinator pozostają bez zmian.
DROP POLICY IF EXISTS "Staff and assigned coaches insert evaluations" ON public.evaluations;
CREATE POLICY "Staff and assigned coaches insert evaluations"
  ON public.evaluations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND public.is_coach_of_training(training_id)
      AND (evaluator_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Staff and assigned coaches update evaluations" ON public.evaluations;
CREATE POLICY "Staff and assigned coaches update evaluations"
  ON public.evaluations
  FOR UPDATE
  TO authenticated
  USING (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND public.is_coach_of_training(training_id)
      AND (evaluator_id = auth.uid())
    )
  )
  WITH CHECK (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND public.is_coach_of_training(training_id)
      AND (evaluator_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Staff and assigned coaches delete evaluations" ON public.evaluations;
CREATE POLICY "Staff and assigned coaches delete evaluations"
  ON public.evaluations
  FOR DELETE
  TO authenticated
  USING (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND public.is_coach_of_training(training_id)
    )
  );

DROP POLICY IF EXISTS "Staff and assigned coaches insert surveys" ON public.post_training_surveys;
CREATE POLICY "Staff and assigned coaches insert surveys"
  ON public.post_training_surveys
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND public.is_coach_of_training(training_id)
    )
  );

DROP POLICY IF EXISTS "Staff and assigned coaches update surveys" ON public.post_training_surveys;
CREATE POLICY "Staff and assigned coaches update surveys"
  ON public.post_training_surveys
  FOR UPDATE
  TO authenticated
  USING (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND public.is_coach_of_training(training_id)
    )
  )
  WITH CHECK (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND public.is_coach_of_training(training_id)
    )
  );

DROP POLICY IF EXISTS "Staff and assigned coaches delete surveys" ON public.post_training_surveys;
CREATE POLICY "Staff and assigned coaches delete surveys"
  ON public.post_training_surveys
  FOR DELETE
  TO authenticated
  USING (
    (public.get_auth_role() = 'master_admin'::public.user_role)
    OR (
      (club_id = public.get_auth_club_id())
      AND public.is_coach_of_training(training_id)
    )
  );
