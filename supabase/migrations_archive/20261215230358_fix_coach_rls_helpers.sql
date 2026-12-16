-- Funkcje pomocnicze RLS: „czy zalogowany użytkownik jest trenerem tej drużyny / tego treningu”.
--
-- Błędy, które naprawiamy:
-- 1. is_coach_of_training zwracało true także dla KOORDYNATORA przypisanego do drużyny
--    w team_coaches. Polityki INSERT/UPDATE/DELETE na evaluations opierają się na tej funkcji,
--    więc koordynator mógł zapisać ocenę zapytaniem prosto do Supabase, z pominięciem aplikacji.
--    (Odczyt ocen, treningów i ankiet koordynator ma osobno — przez swoją rolę w politykach.)
-- 2. Obie funkcje ignorowały team_coaches.revoked_at: trener odpięty od drużyny nadal
--    miał do niej dostęp przez bazę.
-- 3. Brak SET search_path w funkcjach SECURITY DEFINER.
--
-- Wykryte testem: e2e/api/rls.spec.ts › koordynator nie zapisze oceny bezpośrednio w bazie

CREATE OR REPLACE FUNCTION public.is_coach_of_team(check_team_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.team_coaches tc
    WHERE tc.coach_id = auth.uid()
      AND tc.team_id = check_team_id
      AND tc.revoked_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.is_coach_of_training(check_training_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.trainings t
    JOIN public.team_coaches tc
      ON tc.team_id = t.team_id
     AND tc.club_id = t.club_id
    JOIN public.profiles p
      ON p.id = tc.coach_id
    WHERE t.id = check_training_id
      AND tc.coach_id = auth.uid()
      AND tc.revoked_at IS NULL
      AND p.role = 'coach'
      AND p.is_active = true
  );
$$;