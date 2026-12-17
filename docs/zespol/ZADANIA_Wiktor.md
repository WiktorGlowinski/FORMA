# Wiktor: zadania

**Twoja rola:** prowadzisz projekt. Robisz fundament, na którym pracują Mateusz i Jan: bazę danych, logikę na serwerze i najważniejszy ekran trenera, czyli edytor konspektu. Recenzujesz i scalasz wszystkie PR-y oraz jako jedyny wysyłasz zmiany bazy na produkcję.

**Dlaczego Ty:** znasz bazę i zasady bezpieczeństwa, a od Twojego pierwszego PR-a zależy praca reszty zespołu.

## Twoje pliki

Tylko Ty je zmieniasz:

- `supabase/migrations/*`, `supabase/seed.sql`
- `lib/session-plan-types.ts`, `lib/session-plan-validation.ts`
- `app/actions/session-plans.ts`, `app/actions/training-cycles.ts`, `app/actions/assistant.ts`
- `app/trener/[trainingId]/konspekt/page.tsx`, `components/session-plans/editor/*`
- `components/session-plans/plan-outcome-card.tsx`
- `components/coach/quick-evaluation.tsx`: **tylko Ty**, bo to najważniejszy ekran aplikacji

---

## Tydzień 1 (17–23 grudnia): fundament dla wszystkich

**Cel:** do **21 grudnia** baza i akcje są scalone w `main`. Od tego dnia Mateusz i Jan pracują na prawdziwych danych.

- [ ] Jedna migracja z całym schematem dla etapów 1–3 (SQL w specyfikacji, sekcja 2, i w planie, „Dodatek do migracji”). Najpierw każ asystentowi pokazać plan migracji, przejrzyj go, dopiero potem kod.
- [ ] `seed.sql`: profil PZPN dla Akademii Testowej, 3 ćwiczenia w bibliotece, 1 szablon, 1 plan cyklu z tematami tygodni dla U10.
- [ ] Typy w `lib/session-plan-types.ts`: konspekt, blok, ćwiczenie, szablon, ustawienia, plan cyklu, wynik celu. To jest „kontrakt” dla Mateusza i Jana, więc nazwij wszystko czytelnie.
- [ ] Walidacja w `lib/session-plan-validation.ts`: długości pól, maks. 30 bloków, czasy 1–120 min.
- [ ] Akcje w `app/actions/session-plans.ts` (lista w specyfikacji, sekcja 3).
- [ ] Testy bezpieczeństwa w `e2e/api/rls.spec.ts`:
  - [ ] klub B nie widzi konspektów, ćwiczeń ani planów klubu A,
  - [ ] koordynator nie zmienia konspektu treningu,
  - [ ] drugi trener nie zmienia konspektu cudzego treningu,
  - [ ] prywatne ćwiczenie widzi tylko autor,
  - [ ] trener innej drużyny nie zmienia planu cyklu.
- [ ] PR 1 scalony, potem `npx supabase db push --remote` z `main` (najpierw `--dry-run`).
- [ ] Wiadomość do zespołu: „Baza jest, startujecie”. Dodaj listę akcji i typów, z których mają korzystać.

**Gotowe, gdy:** `npm run db:test` przechodzi, testy RLS są zielone, a Mateusz i Jan widzą w lokalnej bazie dane z seeda.

## Tydzień 2 (24 grudnia – 3 stycznia): edytor konspektu

**Cel:** trener potrafi na telefonie ułożyć konspekt i oznaczyć go jako gotowy. W święta tempo będzie mniejsze, więc to jedno zadanie wystarczy.

- [ ] Strona `/trener/[trainingId]/konspekt` (specyfikacja, sekcja 5.2):
  - [ ] nagłówek z danych treningu, edytowalny cel, sprzęt, notatki,
  - [ ] trzy części z blokami, dodawanie pustego bloku, zmiana kolejności strzałkami ↑ ↓,
  - [ ] suma minut wobec długości treningu (ostrzeżenie, nie blokada),
  - [ ] autozapis szkicu i wskaźnik „Zapisano / Zapisywanie…”,
  - [ ] „Oznacz jako gotowy” z listą brakujących pól według profilu,
  - [ ] tryb „Tylko odczyt” dla koordynatora i drugiego trenera.
- [ ] Sprawdź na telefonie (360 px), w ciemnym motywie i przy powiększeniu 1.6×.

**Gotowe, gdy:** konspekt zapisuje się w bazie, po odświeżeniu bloki są w tej samej kolejności, a na 360 px nic się nie rozjeżdża.

## Tydzień 3 (4–10 stycznia): biblioteka w edytorze i pętla po treningu

- [ ] „Dodaj z biblioteki” w edytorze (wyszukiwanie i filtry). Komponent biblioteki robi Mateusz, Ty go tylko osadzasz.
- [ ] „Wczytaj szablon”, „Zapisz jako szablon”, „Zapisz w bibliotece” przy bloku.
- [ ] Karta „Cel konspektu osiągnięty?” jako osobny komponent, wpięta na ekranie „Wszyscy zawodnicy ocenieni.” w `quick-evaluation.tsx`. **Zmiana w tym pliku ma być minimalna,** a istniejące testy oceny muszą przejść bez zmian.
- [ ] Recenzja PR-ów Mateusza i Jana. Postaraj się w ciągu jednego dnia, bo oni czekają.

**Punkt kontrolny 10 stycznia:** etap 1 kompletny na `main`. Jeśli nie, etap 3 zostaje za przełącznikiem.

## Tydzień 4 (11–15 stycznia): etap 2, AI i wdrożenie

- [ ] Akcje planu cyklu i analityki „plan kontra rzeczywistość” w `app/actions/training-cycles.ts`: zapytania, które Mateusz pokaże na ekranie. Uzgodnij z nim kształt danych już na początku tygodnia.
- [ ] Logika przypomnienia 72 h: które treningi mają niezamkniętą obecność. Jan robi widok.
- [ ] „Ułóż konspekt z celu” w asystencie FORMA, za flagą `ai_plan_builder_enabled`. Asystent dostaje tylko cel, kategorię wiekową i ćwiczenia z biblioteki klubu, **bez danych zawodników**.
- [ ] **15 stycznia:** ostatnie migracje na produkcję, test na klubie testowym, włączenie modułu klientowi w ustawieniach.

## Jak pracować z asystentem

Na początek każdej rozmowy:

> Przeczytaj `AGENTS.md`, `docs/zespol/ZADANIA_Wiktor.md`, `docs/SPEC_konspekty_etap1.md` i `docs/PLAN_zespolu_konspekty.md`. Dziś robimy: <zadanie z listy>. Najpierw pokaż plan zmian i listę plików, potem kod.

Po każdej większej zmianie: `npm run lint`, `npx tsc --noEmit`, `npm run test:e2e`.
