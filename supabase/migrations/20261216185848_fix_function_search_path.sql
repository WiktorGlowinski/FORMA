-- Stały search_path dla funkcji, które go nie miały.
--
-- 1. CI: nowsza wersja Supabase CLI wgrywa migracje i seed.sql w jednej sesji. Migracja bazowa
--    (zrzut pg_dump) ustawia na początku search_path = '', więc wyzwalacz handle_player_team_change
--    przy wstawianiu zawodników z seed.sql nie znajdował tabeli player_team_history.
-- 2. Bezpieczeństwo: get_auth_club_id i get_auth_role to funkcje SECURITY DEFINER używane
--    we wszystkich politykach RLS. Bez stałego search_path podatne na podmianę obiektów
--    (Supabase Security Advisor: „Function Search Path Mutable”).
--
-- ALTER FUNCTION nie zmienia treści funkcji, tylko jej ustawienie.

ALTER FUNCTION public.get_auth_club_id() SET search_path = public;
ALTER FUNCTION public.get_auth_role() SET search_path = public;
ALTER FUNCTION public.handle_player_team_change() SET search_path = public;
ALTER FUNCTION public.log_evaluation_audit() SET search_path = public;
ALTER FUNCTION public.sync_training_evaluation_status() SET search_path = public;
ALTER FUNCTION public.update_updated_at_column() SET search_path = public;