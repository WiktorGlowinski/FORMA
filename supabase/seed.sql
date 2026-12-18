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

-- ---------------------------------------------------------------------
-- Ustawienia i dane modułu konspektów (konta trenerów zakłada skrypt E2E)
-- ---------------------------------------------------------------------
INSERT INTO public.club_training_settings (club_id, program_profile)
VALUES ('a0000000-0000-4000-8000-000000000001', 'pzpn');

INSERT INTO public.exercises (
  id, club_id, title, description, equipment, default_duration_min, age_groups, themes, visibility
) VALUES
  (
    'a0000000-0000-4000-8000-000000000501',
    'a0000000-0000-4000-8000-000000000001',
    'Slalom z piłką',
    'Prowadzenie piłki slalomem między pachołkami.',
    'Piłki, pachołki',
    10,
    ARRAY['U10'],
    ARRAY['prowadzenie piłki'],
    'club'
  ),
  (
    'a0000000-0000-4000-8000-000000000502',
    'a0000000-0000-4000-8000-000000000001',
    'Bramki na prowadzenie',
    'Prowadzenie piłki i zmiana kierunku do wolnej bramki.',
    'Piłki, bramki',
    15,
    ARRAY['U10'],
    ARRAY['prowadzenie piłki'],
    'club'
  ),
  (
    'a0000000-0000-4000-8000-000000000503',
    'a0000000-0000-4000-8000-000000000001',
    'Gra 3 na 3',
    'Mała gra z częstymi zmianami kierunku.',
    'Piłki, znaczniki',
    20,
    ARRAY['U10'],
    ARRAY['małe gry'],
    'club'
  ),
  (
    'a0000000-0000-4000-8000-000000000504',
    'a0000000-0000-4000-8000-000000000001',
    'Prywatne ćwiczenie trenera',
    'Ćwiczenie widoczne wyłącznie dla autora.',
    NULL,
    12,
    ARRAY['U10'],
    ARRAY['trening indywidualny'],
    'private'
  );

INSERT INTO public.session_plans (
  id, club_id, template_name, goal, equipment, notes
) VALUES (
  'a0000000-0000-4000-8000-000000000601',
  'a0000000-0000-4000-8000-000000000001',
  'Prowadzenie piłki U10',
  'Prowadzenie piłki ze zmianą kierunku.',
  'Piłki, pachołki, bramki',
  'Przykładowy szablon z trzema częściami.'
);

INSERT INTO public.session_plan_blocks (
  id, club_id, plan_id, part, position, exercise_id, title, duration_min
) VALUES
  (
    'a0000000-0000-4000-8000-000000000611',
    'a0000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-000000000601',
    'wstepna', 0, 'a0000000-0000-4000-8000-000000000501', 'Slalom z piłką', 10
  ),
  (
    'a0000000-0000-4000-8000-000000000612',
    'a0000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-000000000601',
    'glowna', 0, 'a0000000-0000-4000-8000-000000000502', 'Bramki na prowadzenie', 15
  ),
  (
    'a0000000-0000-4000-8000-000000000613',
    'a0000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-000000000601',
    'koncowa', 0, 'a0000000-0000-4000-8000-000000000503', 'Gra 3 na 3', 20
  );

WITH cycle_start AS (
  SELECT date_trunc('week', current_date)::date AS week_start
)
INSERT INTO public.training_cycles (
  id, club_id, team_id, name, starts_on, ends_on, goals
)
SELECT
  'a0000000-0000-4000-8000-000000000701',
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000201',
  'Cykl U10 — prowadzenie piłki',
  week_start,
  week_start + 27,
  'Doskonalenie prowadzenia piłki i zmiany kierunku.'
FROM cycle_start;

WITH cycle_start AS (
  SELECT date_trunc('week', current_date)::date AS week_start
), week_themes(position, theme) AS (
  VALUES
    (0, 'Prowadzenie piłki'),
    (1, 'Zmiana kierunku'),
    (2, 'Prowadzenie pod presją'),
    (3, 'Prowadzenie w małej grze')
)
INSERT INTO public.training_cycle_weeks (id, club_id, cycle_id, week_start, theme)
SELECT
  ('a0000000-0000-4000-8000-' || lpad((712 + position)::text, 12, '0'))::uuid,
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000701',
  cycle_start.week_start + position * 7,
  week_themes.theme
FROM cycle_start
CROSS JOIN week_themes;