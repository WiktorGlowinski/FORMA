# FORMA: moduł konspektów, etap 1 (start testów w ferie)

Specyfikacja dla asystenta. Obowiązuje razem z `AGENTS.md`. Pełny projekt modułu (kontekst, konkurencja, kolejne etapy) jest w dokumencie „FORMA — moduł konspektów i programu szkolenia”.

**Termin:** zamrożenie kodu **15 stycznia 2027**. Najwcześniejsza tura ferii zaczyna się 18 stycznia. Gałąź: `feat/konspekty`, kolejne części przez osobne PR-y do `main` z zielonym E2E.

**Zasada:** moduł jest dodatkiem. Trening bez konspektu działa dokładnie jak dziś. Żadna istniejąca ścieżka (ocena, druga ocena, ankiety, analityka) nie może się zmienić ani wymagać konspektu.

---

## 1. Zakres

### W etapie 1

| # | Funkcja | Rola |
|---|---|---|
| A | Ustawienia modułu klubu: profil `standard` / `pzpn`, włącznik modułu | administrator klubu |
| B | Edytor konspektu przy treningu: nagłówek, 3 części, bloki ćwiczeń, szkic i gotowy | trener |
| C | Biblioteka ćwiczeń klubu, „Zapisz w bibliotece”, szablony konspektów | trener, koordynator |
| D | Eksport do PDF przez stronę do druku, w dwóch układach: FORMA i PZPN | trener, koordynator |
| E | Status konspektu na karcie treningu | trener, koordynator |
| F | Pytanie „Cel konspektu osiągnięty?” po szybkiej ocenie | trener |
| G | Panel „Gotowość dokumentacji” (tylko profil `pzpn`) | koordynator, administrator |

### Poza etapem 1 (nie zaczynać)

Plan cyklu, analityka plan kontra rzeczywistość, eksport listy obecności, przypomnienia 72 h, asystent AI układający konspekt, schematy ćwiczeń na boisku, podpowiedzi wiekowe, profil własny klubu, import z PDF i Worda.

---

## 2. Baza danych

**Jedna nowa migracja:** `npx supabase migration new konspekty_modul`. Nie zmieniaj istniejących migracji ani tabel. Poniższy SQL to punkt wyjścia: sprawdź go `npm run db:test` i testami RLS.

```sql
-- Profil programu klubu i typy modułu konspektów
CREATE TYPE public.training_program_profile AS ENUM ('standard', 'pzpn');
CREATE TYPE public.session_plan_part AS ENUM ('wstepna', 'glowna', 'koncowa');
CREATE TYPE public.session_plan_status AS ENUM ('draft', 'ready');
CREATE TYPE public.plan_goal_outcome AS ENUM ('yes', 'partly', 'no');
CREATE TYPE public.exercise_visibility AS ENUM ('club', 'private');

CREATE TABLE public.club_training_settings (
  club_id uuid PRIMARY KEY REFERENCES public.clubs(id) ON DELETE CASCADE,
  program_profile public.training_program_profile NOT NULL DEFAULT 'standard',
  session_plans_enabled boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  description text CHECK (char_length(description) <= 2000),
  organization text CHECK (char_length(organization) <= 1000),
  coaching_points text CHECK (char_length(coaching_points) <= 1000),
  equipment text CHECK (char_length(equipment) <= 300),
  default_duration_min smallint CHECK (default_duration_min BETWEEN 1 AND 120),
  age_groups text[] NOT NULL DEFAULT '{}',
  themes text[] NOT NULL DEFAULT '{}',
  visibility public.exercise_visibility NOT NULL DEFAULT 'club',
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.session_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  training_id uuid UNIQUE REFERENCES public.trainings(id) ON DELETE CASCADE, -- NULL = szablon
  team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  template_name text CHECK (char_length(template_name) <= 120),
  goal text CHECK (char_length(goal) <= 500),
  equipment text CHECK (char_length(equipment) <= 500),
  notes text CHECK (char_length(notes) <= 2000),
  status public.session_plan_status NOT NULL DEFAULT 'draft',
  ready_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_plans_template_has_name CHECK (training_id IS NOT NULL OR template_name IS NOT NULL)
);

CREATE TABLE public.session_plan_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.session_plans(id) ON DELETE CASCADE,
  part public.session_plan_part NOT NULL,
  position smallint NOT NULL CHECK (position >= 0),
  exercise_id uuid REFERENCES public.exercises(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  duration_min smallint CHECK (duration_min BETWEEN 1 AND 120),
  description text CHECK (char_length(description) <= 2000),
  organization text CHECK (char_length(organization) <= 1000),
  coaching_points text CHECK (char_length(coaching_points) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.session_plan_outcomes (
  plan_id uuid PRIMARY KEY REFERENCES public.session_plans(id) ON DELETE CASCADE,
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  coach_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  goal_outcome public.plan_goal_outcome NOT NULL,
  note text CHECK (char_length(note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX exercises_club_idx ON public.exercises (club_id) WHERE archived_at IS NULL;
CREATE INDEX session_plans_club_template_idx ON public.session_plans (club_id) WHERE training_id IS NULL;
CREATE INDEX session_plan_blocks_plan_idx ON public.session_plan_blocks (plan_id, part, position);

-- updated_at
CREATE TRIGGER tr_club_training_settings_updated_at BEFORE UPDATE ON public.club_training_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER tr_exercises_updated_at BEFORE UPDATE ON public.exercises FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER tr_session_plans_updated_at BEFORE UPDATE ON public.session_plans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER tr_session_plan_blocks_updated_at BEFORE UPDATE ON public.session_plan_blocks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER tr_session_plan_outcomes_updated_at BEFORE UPDATE ON public.session_plan_outcomes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Kto może edytować dany konspekt (SECURITY DEFINER, stały search_path)
CREATE FUNCTION public.can_edit_session_plan(check_plan_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.session_plans sp
    WHERE sp.id = check_plan_id
      AND sp.club_id = public.get_auth_club_id()
      AND (
        (sp.training_id IS NOT NULL AND public.is_coach_of_training(sp.training_id))
        OR (sp.training_id IS NULL AND (
              sp.author_id = auth.uid()
              OR public.get_auth_role() IN ('club_admin', 'coordinator')))
      )
  );
$$;

ALTER TABLE public.club_training_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_plan_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_plan_outcomes ENABLE ROW LEVEL SECURITY;

-- Ustawienia: czyta cały sztab klubu, zmienia administrator klubu
CREATE POLICY "Club staff read training settings" ON public.club_training_settings FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Club admin writes training settings" ON public.club_training_settings FOR ALL TO authenticated
  USING (club_id = public.get_auth_club_id() AND public.get_auth_role() = 'club_admin')
  WITH CHECK (club_id = public.get_auth_club_id() AND public.get_auth_role() = 'club_admin');

-- Biblioteka: klubowe widzi klub, prywatne tylko autor
CREATE POLICY "Club staff read exercises" ON public.exercises FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id() AND (visibility = 'club' OR author_id = auth.uid()));
CREATE POLICY "Club staff create exercises" ON public.exercises FOR INSERT TO authenticated
  WITH CHECK (club_id = public.get_auth_club_id() AND author_id = auth.uid());
CREATE POLICY "Author or coordinator edits exercises" ON public.exercises FOR UPDATE TO authenticated
  USING (club_id = public.get_auth_club_id() AND (author_id = auth.uid() OR public.get_auth_role() IN ('club_admin', 'coordinator')))
  WITH CHECK (club_id = public.get_auth_club_id());

-- Konspekty: czyta sztab klubu; tworzy trener treningu (konspekt) lub każdy ze sztabu (szablon)
CREATE POLICY "Club staff read session plans" ON public.session_plans FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Coach creates session plans" ON public.session_plans FOR INSERT TO authenticated
  WITH CHECK (
    club_id = public.get_auth_club_id() AND author_id = auth.uid()
    AND ((training_id IS NOT NULL AND public.is_coach_of_training(training_id)) OR training_id IS NULL)
  );
CREATE POLICY "Editor updates session plans" ON public.session_plans FOR UPDATE TO authenticated
  USING (public.can_edit_session_plan(id)) WITH CHECK (club_id = public.get_auth_club_id());
CREATE POLICY "Editor deletes session plans" ON public.session_plans FOR DELETE TO authenticated
  USING (public.can_edit_session_plan(id));

CREATE POLICY "Club staff read plan blocks" ON public.session_plan_blocks FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Editor writes plan blocks" ON public.session_plan_blocks FOR ALL TO authenticated
  USING (club_id = public.get_auth_club_id() AND public.can_edit_session_plan(plan_id))
  WITH CHECK (club_id = public.get_auth_club_id() AND public.can_edit_session_plan(plan_id));

CREATE POLICY "Club staff read plan outcomes" ON public.session_plan_outcomes FOR SELECT TO authenticated
  USING (club_id = public.get_auth_club_id());
CREATE POLICY "Training coach writes plan outcomes" ON public.session_plan_outcomes FOR ALL TO authenticated
  USING (club_id = public.get_auth_club_id() AND public.can_edit_session_plan(plan_id))
  WITH CHECK (club_id = public.get_auth_club_id() AND public.can_edit_session_plan(plan_id) AND coach_id = auth.uid());
```

Uwagi:
- **Koordynator nie edytuje konspektu konkretnego treningu**, nawet jeśli jest w `team_coaches`: `is_coach_of_training` po poprawce RLS zwraca `true` tylko dla roli `coach`. Szablony i bibliotekę koordynator edytuje.
- Brak wiersza w `club_training_settings` = profil `standard`, moduł włączony. Kod tak to traktuje, bez seedowania wierszy dla istniejących klubów.
- Dopisz do `supabase/seed.sql` ustawienia `pzpn` dla Akademii Testowej, 3 ćwiczenia w bibliotece i 1 szablon. Klub Obcy zostaje bez ustawień, czyli z profilem domyślnym.

---

## 3. Logika i Server Actions

Nowy plik `app/actions/session-plans.ts` (`"use server"`). Każda akcja według kolejności z `AGENTS.md` §5: `getUser`, profil i rola, uprawnienia do obiektu, walidacja, zapytanie z `club_id`, wynik `{ success, error }` po polsku. **Domyślnie klient sesji `supabase`**, bo polityki RLS powyżej obejmują wszystkie przypadki. `supabaseAdmin` tylko w panelu gotowości, jeśli zajdzie potrzeba, i po sprawdzeniu roli.

| Akcja | Kto | Co robi |
|---|---|---|
| `getTrainingSettingsAction()` | sztab | profil i włącznik modułu, z domyślnymi wartościami przy braku wiersza |
| `updateTrainingSettingsAction(input)` | `club_admin` | upsert ustawień klubu |
| `getSessionPlanForTrainingAction(trainingId)` | sztab z dostępem do treningu | konspekt z blokami (posortowanymi po `part`, `position`) albo `null`, plus `canEdit` |
| `saveSessionPlanAction(input)` | trener treningu | tworzy lub aktualizuje nagłówek i **całą listę bloków w jednej operacji**: usuwa bloki spoza listy, wstawia nowe, aktualizuje istniejące. Waliduje długości jak w SQL i maksymalnie 30 bloków. |
| `markSessionPlanReadyAction(planId)` | trener treningu | sprawdza wymagane pola profilu (§4), ustawia `ready` i `ready_at` |
| `listExercisesAction(filters)` | sztab | biblioteka: wyszukiwanie po tytule, filtr po temacie i kategorii wiekowej, bez zarchiwizowanych |
| `saveExerciseAction(input)` / `archiveExerciseAction(id)` | autor, koordynator, admin | zapis ćwiczenia; „usuwanie” = `archived_at` |
| `listTemplatesAction()` / `saveAsTemplateAction(planId, name)` / `applyTemplateAction(trainingId, templateId)` | sztab | szablony: kopia nagłówka i bloków, nigdy referencja |
| `saveSessionPlanOutcomeAction(planId, outcome, note)` | trener treningu | wynik celu po treningu |
| `getDocumentationReadinessAction(range)` | koordynator, `club_admin` | tylko przy profilu `pzpn`: treningi ze statusem `completed` z ostatnich 14 dni bez konspektu `ready` |

Typy zwracane opisz w `lib/session-plan-types.ts`. Bez `any`. Walidację wejścia umieść w `lib/session-plan-validation.ts`, wzorem `lib/player-validation.ts`.

---

## 4. Profile programu

| | `standard` | `pzpn` |
|---|---|---|
| Wymagane przy „Gotowy” | cel i ≥ 1 blok | cel, ≥ 1 blok w **każdej** z 3 części, czas trwania każdego bloku, sprzęt |
| Domyślny układ PDF | FORMA | PZPN (FORMA dostępny jako drugi) |
| Panel „Gotowość dokumentacji” | ukryty | widoczny dla koordynatora i administratora |
| Słowo „PZPN” w UI | **nigdzie** | tylko przy eksporcie PDF i w panelu gotowości |

Logikę profilu trzymaj w jednym miejscu: `lib/training-program.ts` z funkcjami `getRequiredFields(profile)` i `validatePlanForReady(plan, profile)`. Komponenty nie sprawdzają profilu na własną rękę.

---

## 5. Ekrany

Styl według `AGENTS.md` §6. Wszystkie nowe ekrany mają działać na 360 px, w obu motywach i przy powiększeniu 1.6×.

### 5.1 Karta treningu (`/trener`, lista jednostek)

Mały znacznik obok istniejących informacji: `Konspekt: brak` (wyciszony), `Szkic` (`zero`), `Gotowy` (`plus`). Klik prowadzi do edytora. Bez zmiany układu karty i istniejących przycisków. Gdy moduł jest wyłączony, nie ma znacznika.

### 5.2 Edytor: `/trener/[trainingId]/konspekt` (nowa strona)

- `page.tsx`: `await connection()`, `getActiveStaff`, odczyt przez akcję i `<Suspense>`, jak w `app/trener/[trainingId]/page.tsx`. Wejście bez dostępu daje ten sam komunikat co inne strony treningu.
- Nagłówek tylko do odczytu, z danych treningu: data, godziny, drużyna, kategoria wiekowa, temat (`trainings.topic`). Edytowalne: **cel** (domyślnie z `trainings.main_goal`), sprzęt, notatki.
- Trzy sekcje: „Część wstępna”, „Część główna”, „Część końcowa”. W każdej lista bloków (karta `border-2`), a w bloku: tytuł, czas w minutach, opis, organizacja, wskazówki. Dłuższe pola są zwinięte, dopóki puste.
- „Dodaj ćwiczenie” w sekcji otwiera wybór: **Z biblioteki** (wyszukiwarka, filtr po temacie i kategorii) albo **Puste**. Na telefonie jako arkusz od dołu.
- Kolejność zmieniana przyciskami ↑ i ↓ (`aria-label` „Przesuń wyżej/niżej: <tytuł>”), bez przeciągania.
- Pasek podsumowania: suma minut wobec długości treningu (`end_time − start_time`). Przy przekroczeniu tylko ostrzeżenie w kolorze `bib`, nigdy blokada.
- Autozapis szkicu 1,5 s po ostatniej zmianie (debounce) i wskaźnik „Zapisano / Zapisywanie…” jak w szybkiej ocenie. Konflikt dwóch edytorów: ostatni zapis wygrywa (wystarczy w etapie 1).
- Akcje na dole: **„Oznacz jako gotowy”** (pokazuje brakujące pola profilu przy nich), **„Eksportuj PDF”**, **„Zapisz jako szablon”**, **„Wczytaj szablon”** (tylko gdy konspekt jest pusty albo po potwierdzeniu).
- Przy każdym bloku „Zapisz w bibliotece”: tworzy ćwiczenie z treści bloku.
- Koordynator i drugi trener widzą edytor w trybie „Tylko odczyt”, tak jak w ocenie, z możliwością eksportu PDF.
- `BackLink` „Wróć do jednostki” prowadzi do `/trener/[trainingId]`. Na ekranie treningu dodaj `ActionChip` „Konspekt”.

### 5.3 Pytanie o cel po ocenie

W `components/coach/quick-evaluation.tsx`, na ekranie „Wszyscy zawodnicy ocenieni.”, **tylko gdy trening ma konspekt**: jedna karta „Cel konspektu: <cel>. Osiągnięty?” z trzema przyciskami Tak / Częściowo / Nie i opcjonalną notatką. Nie blokuje niczego i nie zmienia istniejącej logiki zapisu ocen. Zmiana w tym pliku ma być minimalna, najlepiej jako osobny komponent `components/session-plans/plan-outcome-card.tsx`.

### 5.4 Biblioteka: `/koordynator/biblioteka` (nowa)

Lista ćwiczeń z wyszukiwarką, dodawanie, edycja, archiwizacja i zakładka „Szablony”. Trener korzysta z biblioteki przez edytor, bez osobnej strony w etapie 1.

### 5.5 Ustawienia: `/admin`, nowa sekcja „Szkolenie”

Dwa pola: włącznik „Konspekty treningów” i wybór profilu: „Standard” albo „Program Certyfikacji PZPN dla Szkółek Piłkarskich”, z jednym zdaniem opisu przy każdym.

### 5.6 Panel „Gotowość dokumentacji” (profil `pzpn`)

W panelu koordynatora: karta z liczbą treningów bez gotowego konspektu z ostatnich 14 dni i lista: data, drużyna, trener, status (`brak` / `szkic`), link do edytora. Gdy wszystko jest gotowe: „Dokumentacja kompletna”.

---

## 6. PDF

**Bez nowych zależności.** Strona `/trener/[trainingId]/konspekt/druk?uklad=forma|pzpn` renderuje konspekt jako dokument A4 z regułami `@media print` w `app/globals.css`: ukrycie paneli, widgetów i nawigacji, czarno-białe obramowania, `break-inside: avoid` dla bloków. Przycisk „Eksportuj PDF” otwiera ją i wywołuje `window.print()`. Użytkownik wybiera „Zapisz jako PDF”, co działa w Chrome, Safari i na Androidzie.

- **Układ FORMA:** nagłówek z nazwą klubu i logo (`clubs.logo_url`), styl Pitch w wersji do druku.
- **Układ PZPN:** neutralny dokument tabelaryczny. Nagłówek: klub, trener, drużyna i kategoria wiekowa, data, godzina, miejsce, temat, cel. Dalej trzy tabele (część wstępna, główna, końcowa) z kolumnami: ćwiczenie i opis, organizacja, czas, wskazówki. Stopka: sprzęt, suma czasu i podpis trenera. Bez logo i kolorów FORMY.
- Nazwa pliku przez `<title>`: `Konspekt_<drużyna>_<RRRR-MM-DD>`.
- Uwaga z dokumentacji PZPN: do systemu wgrywa się **plik PDF** przy wydarzeniu. Układ PZPN trzymaj w jednym komponencie (`components/session-plans/print-pzpn.tsx`), żeby po otrzymaniu wzoru od klienta zmiana dotyczyła jednego pliku.

---

## 7. Testy (wymagane przed scaleniem)

- `e2e/api/rls.spec.ts`:
  - trener innego klubu nie czyta konspektów, bloków ani ćwiczeń klubu A,
  - koordynator nie zmienia konspektu treningu (blok, nagłówek ani wynik),
  - drugi trener nie zmienia konspektu treningu prowadzonego przez innego,
  - prywatne ćwiczenie nie jest widoczne dla innych trenerów.
- `e2e/staff/session-plan.spec.ts`:
  - trener tworzy konspekt z dwóch bloków (jeden z biblioteki), odświeża stronę i bloki są w bazie w tej samej kolejności,
  - „Oznacz jako gotowy” w profilu `pzpn` pokazuje brakujące pola, a po ich uzupełnieniu ustawia status,
  - status na karcie treningu zmienia się na „Gotowy”,
  - strona druku w obu układach zawiera cel i tytuły bloków,
  - koordynator widzi tryb „Tylko odczyt” i panel gotowości z treningiem bez konspektu,
  - pytanie o cel pojawia się po ocenie tylko na treningu z konspektem.
- Wszystkie istniejące testy przechodzą bez zmian. W szczególności `evaluation.spec.ts` i `demo.spec.ts`.

---

## 8. Kolejność pracy i PR-y

| PR | Zawartość | Do |
|---|---|---|
| 1 | migracja, seed, typy, walidacja, `session-plans.ts`, testy RLS | 23.12 |
| 2 | edytor konspektu, status na karcie treningu, link z treningu | 5.01 |
| 3 | biblioteka, szablony, „Zapisz w bibliotece” | 9.01 |
| 4 | strona druku w obu układach, ustawienia w `/admin` | 12.01 |
| 5 | pytanie o cel, panel gotowości, testy E2E, poprawki | 15.01 |

Po scaleniu PR 1 migrację na produkcję wysyła człowiek: `npx supabase db push --remote` z `main`. Po każdym PR: `npm run lint`, `npx tsc --noEmit`, `npm run test:e2e` i raport według `AGENTS.md` §10. **Commity tylko na prośbę.**
