# FORMA: podział pracy nad modułem konspektów (etapy 1–3)

Uzupełnia `docs/SPEC_konspekty_etap1.md`. Cel: **cały moduł gotowy na ferie**, ale tak, żeby etap 1 był pewny niezależnie od reszty.

## Zasady współpracy

1. **Jedna osoba zmienia bazę: Wiktor.** Pozostali zgłaszają potrzeby (kolumna, tabela, polityka) Wiktorowi, a nie piszą migracji sami. Zero konfliktów w `supabase/migrations/`.
2. **Cały schemat (etapy 1–3) wchodzi w pierwszym tygodniu**, w PR 1. Potem nikt nie czeka na bazę.
3. **Każdy ma swoje pliki** (tabela niżej). Zmiana w cudzym pliku to mały PR z opisem, oznaczony do recenzji właściciela.
4. **Kontrakt najpierw:** typy w `lib/session-plan-types.ts` i sygnatury akcji są w PR 1. UI powstaje od razu na prawdziwych akcjach i danych z `seed.sql`.
5. **Etap 3 za przełącznikiem.** Wszystko z etapu 3 ma flagę w `club_training_settings` (domyślnie wyłączoną) i może wejść do `main` niedokończone, bez wpływu na klienta.
6. **Gałęzie od `main`, małe PR-y** (najwyżej 1–2 dni pracy), zielone E2E, scala Wiktor. Każdy w swoim asystencie korzysta z `AGENTS.md`.

## Kto co robi

| | **Wiktor** (prowadzenie, baza) | **Mateusz** (panel koordynatora) | **Jan** (doskok) |
|---|---|---|---|
| **Etap 1** | migracja i RLS, `app/actions/session-plans.ts`, edytor konspektu `/trener/[id]/konspekt`, karta „Cel osiągnięty?” po ocenie | biblioteka i szablony `/koordynator/biblioteka`, panel „Gotowość dokumentacji”, podgląd konspektu w treningu koordynatora | ustawienia „Szkolenie” w `/admin`, strona druku i PDF w dwóch układach, status na karcie treningu i `ActionChip` „Konspekt” |
| **Etap 2** | akcje planu cyklu i analityki (zapytania), przypomnienie 72 h (logika) | plan cyklu drużyny (UI), plan kontra rzeczywistość w analityce koordynatora | eksport listy obecności 3-stanowej, podpowiedzi wiekowe w edytorze (`lib/training-program.ts`) |
| **Etap 3** | asystent FORMA: „Ułóż konspekt z celu” | — | temat treningu w ankiecie dla dzieci, schematy ćwiczeń SVG (jeśli zostanie czas) |
| **Zawsze** | recenzja i scalanie PR-ów, `db push --remote` po scaleniu migracji | testy E2E swoich ekranów | testy E2E `session-plan.spec.ts`, pomoc tam, gdzie jest opóźnienie |

### Właściciele plików

| Właściciel | Pliki |
|---|---|
| Wiktor | `supabase/migrations/*`, `supabase/seed.sql`, `lib/session-plan-types.ts`, `lib/session-plan-validation.ts`, `app/actions/session-plans.ts`, `app/actions/training-cycles.ts`, `app/trener/[trainingId]/konspekt/page.tsx`, `components/session-plans/editor/*`, `components/session-plans/plan-outcome-card.tsx`, **`components/coach/quick-evaluation.tsx`** (tylko Wiktor), `app/actions/assistant.ts` |
| Mateusz | `app/koordynator/**` (w tym nowe `biblioteka/`, `plan/`), `components/coordinator/**`, `components/session-plans/library/*` |
| Jan | `app/admin/szkolenie/**`, `app/trener/[trainingId]/konspekt/druk/**`, `components/session-plans/print-*.tsx`, sekcja `@media print` w `app/globals.css`, `lib/training-program.ts`, `components/surveys/**` (temat w ankiecie), `e2e/staff/session-plan.spec.ts` |

## Harmonogram

| Tydzień | Wiktor | Mateusz | Jan |
|---|---|---|---|
| **17–23.12** | PR 1: migracja etapów 1–3, seed, typy, walidacja, akcje odczytu i zapisu, testy RLS. **Scalony do 21.12.** | Po PR 1: szkielet `/koordynator/biblioteka` (lista i wyszukiwanie) | Ustawienia „Szkolenie” w `/admin`, status na karcie treningu |
| **24.12–3.01** (święta) | Edytor konspektu: nagłówek, 3 części, bloki, autozapis, „Gotowy” | Biblioteka: dodawanie, edycja, archiwizacja; zakładka Szablony | Strona druku: układ FORMA, potem PZPN, CSS `@media print` |
| **4–10.01** | Wybór z biblioteki i szablonu w edytorze, karta „Cel osiągnięty?” | Panel „Gotowość dokumentacji”, plan cyklu (UI) | Eksport obecności, podpowiedzi wiekowe, E2E `session-plan.spec.ts` |
| **11–15.01** | Akcje planu cyklu i analityki, „Ułóż z celu” (za flagą), recenzje | Plan kontra rzeczywistość, poprawki | Temat w ankiecie dla dzieci, poprawki, pełna regresja na telefonie |
| **15.01** | **Zamrożenie kodu.** Produkcja: `db push --remote`, test na klubie testowym, włączenie modułu klientowi | | |

## Punkty kontrolne (decyzje „tniemy czy nie”)

| Data | Sprawdzamy | Jeśli nie |
|---|---|---|
| **21.12** | PR 1 (baza i akcje) scalony, testy RLS zielone | Wszyscy pomagają Wiktorowi; UI czeka maks. 2 dni |
| **3.01** | Edytor zapisuje konspekt, PDF w układzie PZPN działa | Jan przechodzi na pomoc przy edytorze; podpowiedzi wiekowe przechodzą po feriach |
| **10.01** | Etap 1 kompletny na `main`, E2E zielone | Etap 3 zostaje za flagą i jest kończony w trakcie testów; nic z etapu 3 nie blokuje 15.01 |
| **13.01** | Etap 2 kompletny | Brakujące elementy etapu 2 wyłączone przełącznikiem, dokończone w pierwszym tygodniu ferii |

Zamrożenie 15.01 dotyczy tego, co klient zobaczy pierwszego dnia. Nie zatrzymuje pracy: kolejne PR-y wchodzą w trakcie ferii, każdy z zielonym E2E.

## Dodatek do migracji (etap 2–3), dla Wiktora

Do tej samej migracji co etap 1:

```sql
CREATE TABLE public.training_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK (ends_on >= starts_on),
  goals text CHECK (char_length(goals) <= 2000),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.training_cycle_weeks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.training_cycles(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  theme text NOT NULL CHECK (char_length(theme) BETWEEN 2 AND 200),
  UNIQUE (cycle_id, week_start)
);

ALTER TABLE public.session_plans ADD COLUMN cycle_id uuid REFERENCES public.training_cycles(id) ON DELETE SET NULL;

ALTER TABLE public.club_training_settings
  ADD COLUMN cycle_plans_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN ai_plan_builder_enabled boolean NOT NULL DEFAULT false,      -- etap 3, flaga
  ADD COLUMN kids_survey_topic_enabled boolean NOT NULL DEFAULT false,    -- etap 3, flaga
  ADD COLUMN min_game_share_kids smallint NOT NULL DEFAULT 50 CHECK (min_game_share_kids BETWEEN 0 AND 100),
  ADD COLUMN min_final_game_minutes smallint NOT NULL DEFAULT 20 CHECK (min_final_game_minutes BETWEEN 0 AND 60);

ALTER TABLE public.session_plan_blocks ADD COLUMN is_game boolean NOT NULL DEFAULT false;  -- do podpowiedzi wiekowych

-- RLS: czyta sztab klubu; plan cyklu zmienia koordynator, administrator i trenerzy drużyny
ALTER TABLE public.training_cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_cycle_weeks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Club staff read cycles" ON public.training_cycles FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Planners write cycles" ON public.training_cycles FOR ALL TO authenticated
  USING (club_id = public.get_auth_club_id() AND (public.get_auth_role() IN ('club_admin', 'coordinator') OR public.is_coach_of_team(team_id)))
  WITH CHECK (club_id = public.get_auth_club_id() AND (public.get_auth_role() IN ('club_admin', 'coordinator') OR public.is_coach_of_team(team_id)));

CREATE POLICY "Club staff read cycle weeks" ON public.training_cycle_weeks FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Planners write cycle weeks" ON public.training_cycle_weeks FOR ALL TO authenticated
  USING (club_id = public.get_auth_club_id() AND EXISTS (
    SELECT 1 FROM public.training_cycles c WHERE c.id = cycle_id
      AND (public.get_auth_role() IN ('club_admin', 'coordinator') OR public.is_coach_of_team(c.team_id))))
  WITH CHECK (club_id = public.get_auth_club_id());

CREATE TRIGGER tr_training_cycles_updated_at BEFORE UPDATE ON public.training_cycles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
```

Uwagi:
- `is_game` jest potrzebne do podpowiedzi wiekowych (udział gier w czasie, gra na koniec).
- Progi są w ustawieniach klubu, bo podpowiedzi nigdy nie są twardą regułą.
- Obecność 3-stanowa nie potrzebuje tabeli. Mapowanie z `evaluations.absence_reason` robi `lib/attendance.ts`: `excused`, `sick`, `injury` → usprawiedliwiony; `unexcused` → nieobecny; obecny → obecny.
- Testy RLS dla cykli: trener innej drużyny nie zmienia planu cyklu, klub B nie czyta cykli klubu A.

## Polecenia startowe dla asystentów

**Wiktor:**
> Przeczytaj `AGENTS.md`, `docs/SPEC_konspekty_etap1.md` i `docs/PLAN_zespolu_konspekty.md`. Zrób PR 1: jedną migrację z SQL ze specyfikacji i dodatku z planu, seed, typy w `lib/session-plan-types.ts`, walidację, akcje w `app/actions/session-plans.ts` i `app/actions/training-cycles.ts` oraz testy RLS w `e2e/api/rls.spec.ts`. Najpierw pokaż mi plan migracji i listę akcji z sygnaturami, zanim napiszesz kod.

**Mateusz:**
> Przeczytaj `AGENTS.md`, `docs/SPEC_konspekty_etap1.md` (sekcje 5.4 i 5.6) i `docs/PLAN_zespolu_konspekty.md`. Pracujesz tylko w plikach z kolumny „Mateusz”. Nie twórz migracji: jeśli brakuje czegoś w bazie, wypisz to i zatrzymaj się. Zacznij od `/koordynator/biblioteka` na akcjach z `app/actions/session-plans.ts`, typach z `lib/session-plan-types.ts` i danych z `seed.sql`.

**Jan:**
> Przeczytaj `AGENTS.md`, `docs/SPEC_konspekty_etap1.md` (sekcje 5.1, 5.5 i 6) i `docs/PLAN_zespolu_konspekty.md`. Pracujesz tylko w plikach z kolumny „Jan”. Nie twórz migracji ani nie zmieniaj `quick-evaluation.tsx`. Zacznij od sekcji „Szkolenie” w `/admin`, potem strona druku konspektu w dwóch układach, bez nowych zależności.
