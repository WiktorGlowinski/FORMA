-- =====================================================================
-- FORMA: dane testowe dla LOKALNEJ bazy (supabase start / db reset)
-- Uruchamiane automatycznie przez `npx supabase db reset`.
-- NIGDY nie wykonuj tego pliku na produkcji.
--
-- Konta użytkowników, przypisania trenerów i treningi zakłada osobno
-- skrypt scripts/seed-test-users.mjs (konta muszą powstać przez Auth API).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Storage: koszyki tworzone kiedyś ręcznie w panelu, nie ma ich w migracjach
-- ---------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('avatars',     'avatars',     true),   -- zdjęcia zawodników i trenerów (getPublicUrl)
  ('club-assets', 'club-assets', true),   -- logo klubu
  ('bug-reports', 'bug-reports', false)   -- zrzuty ekranu ze zgłoszeń (signed URL)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------
-- Kluby: A = klub testowy, B = obcy klub do testów izolacji danych
-- ---------------------------------------------------------------------
INSERT INTO public.clubs (id, name, slug) VALUES
  ('a0000000-0000-4000-8000-000000000001', 'Akademia Testowa', 'akademia-testowa'),
  ('b0000000-0000-4000-8000-000000000001', 'Klub Obcy',        'klub-obcy');

INSERT INTO public.seasons (id, club_id, name, start_date, end_date, is_current) VALUES
  ('a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000001', '2026/2027', '2026-07-01', '2027-06-30', true),
  ('b0000000-0000-4000-8000-000000000101', 'b0000000-0000-4000-8000-000000000001', '2026/2027', '2026-07-01', '2027-06-30', true);

-- ---------------------------------------------------------------------
-- Drużyny: U10 (wariant ankiety dla dzieci), U16 (wariant standardowy)
-- ---------------------------------------------------------------------
INSERT INTO public.teams (id, club_id, season_id, name, age_group) VALUES
  ('a0000000-0000-4000-8000-000000000201', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'U10 Orły',    'U10'),
  ('a0000000-0000-4000-8000-000000000202', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'U16 Sokoły',  'U16'),
  ('b0000000-0000-4000-8000-000000000201', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'U12 Obcy',    'U12');

-- ---------------------------------------------------------------------
-- Zawodnicy (dane fikcyjne, adresy w domenie .test)
-- ---------------------------------------------------------------------
INSERT INTO public.players (id, club_id, current_team_id, first_name, last_name, birth_year, jersey_number, parent_name, parent_email, preferred_survey_recipient) VALUES
  -- U10 Orły
  ('a0000000-0000-4000-8000-000000000301', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000201', 'Adam',    'Testowy',   2016,  7, 'Anna Testowa',   'rodzic1@forma.test', 'parent'),
  ('a0000000-0000-4000-8000-000000000302', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000201', 'Bartek',  'Próbny',    2016, 10, 'Beata Próbna',   'rodzic2@forma.test', 'parent'),
  ('a0000000-0000-4000-8000-000000000303', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000201', 'Cezary',  'Przykład',  2017,  4, 'Celina Przykład','rodzic3@forma.test', 'parent'),
  ('a0000000-0000-4000-8000-000000000304', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000201', 'Damian',  'Wzorcowy',  2016,  1, 'Dorota Wzorcowa','rodzic4@forma.test', 'parent'),
  -- U16 Sokoły
  ('a0000000-0000-4000-8000-000000000311', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000202', 'Emil',    'Starszy',   2010,  9, NULL, NULL, 'player'),
  ('a0000000-0000-4000-8000-000000000312', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000202', 'Filip',   'Dorosły',   2010,  5, NULL, NULL, 'player'),
  ('a0000000-0000-4000-8000-000000000313', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000202', 'Grzegorz','Juniorski', 2011, 11, NULL, NULL, 'player'),
  -- Klub Obcy (nie może być widoczny dla klubu A)
  ('b0000000-0000-4000-8000-000000000301', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000201', 'Obcy',    'Zawodnik',  2014,  8, NULL, NULL, 'player'),
  ('b0000000-0000-4000-8000-000000000302', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000201', 'Inny',    'Gracz',     2014,  3, NULL, NULL, 'player');