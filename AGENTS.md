<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# FORMA: zasady dla agentów AI

Obowiązują każdego asystenta pracującego w tym repo (Claude, Gemini, Copilot, Cursor, Codex). Plik jest czytany na starcie każdej sesji, więc jest krótki. Szczegóły są w `docs/` i w kodzie.

**Zasada nadrzędna: nie psuj tego, co działa.** Trzymaj się istniejącej budowy projektu. Zmieniaj tylko to, o co poproszono. Jeśli zmiana wykracza poza zadanie albo dotyka czegoś z sekcji „Zapytaj najpierw”, zatrzymaj się i zapytaj.

## 1. Projekt w skrócie

- **Co to jest:** SaaS dla akademii piłkarskich. Ocena zawodnika po treningu (`-`, `0`, `+`, nieobecność), ankiety samopoczucia, druga ocena trenerska, analityka, panele: `/admin`, `/koordynator`, `/trener`, `/master-admin`, strona publiczna i `/demo`.
- **Stack:** Next.js 16 (App Router, Server Actions, `cacheComponents`, `proxy.ts` zamiast middleware), React 19, TypeScript `strict`, Tailwind 4 (tokeny `oklch` w `app/globals.css`), shadcn `base-nova` na Base UI, Zustand 5, Recharts 3, Supabase (Postgres, RLS, Auth, Storage).
- **Mapa:**
  - `app/actions/*.ts`: Server Actions (`"use server"`), jedyna droga zapisu danych z UI.
  - `lib/`: logika współdzielona:
    - `access.ts`: role i `getActiveStaff`,
    - `training-access.ts`: kto może edytować trening,
    - `supabase-server.ts`: klient sesji,
    - `supabase-admin.ts`: klient `service_role`,
    - `error-message.ts`, `player-validation.ts`.
  - `components/<obszar>/`: komponenty paneli. `components/ui/`: wspólne elementy UI (`button`, `back-link`, `action-chip`, `card-cta`, `theme-toggle`).
  - `store/`: Zustand (stan klienta, kolejka offline ocen).
  - `supabase/migrations/`: schemat bazy. `supabase/seed.sql` i `scripts/seed-test-users.mjs`: dane testowe.
  - `e2e/`: testy Playwright. `docs/adr_*.md`: decyzje architektoniczne. **Przeczytaj właściwy ADR, zanim zmienisz dany obszar.**
- **Język:** teksty w UI, komunikaty błędów, komentarze i commity po polsku. Identyfikatory w kodzie po angielsku.
- **Asystent FORMY (`docs/asystent/`):** przy każdej zmianie funkcji, napisów przycisków, tras paneli lub uprawnień zaktualizuj odpowiedni plik w `docs/asystent/` oraz mapę `lib/assistant/app-map.ts`.

## 2. Oszczędność tokenów

- Zanim otworzysz plik, znajdź miejsce wyszukiwaniem (`grep`/search po nazwie funkcji, tekście z UI, `aria-label`). Czytaj tylko potrzebne fragmenty dużych plików. `coach.ts`, `quick-evaluation.tsx`, `training-board.tsx` i `assistant-widget.tsx` mają ponad 1000 linii.
- Nie czytaj ponownie pliku, który już masz w kontekście, jeśli się nie zmienił.
- Nie czytaj `node_modules/` poza dokumentacją Next z bloku na górze, ani `.next/`, `package-lock.json`, `supabase/migrations_archive/`, `playwright-report/` i `test-results/`.
- Edytuj fragmentami (diff/replace), a nie przepisując całe pliki. Nie wklejaj całych plików do odpowiedzi.
- Polecenia uruchamiaj z ograniczonym wyjściem. Przy długich logach pokazuj tylko błędy i podsumowanie.
- Najpierw najtańsze sprawdzenie (`tsc`, `lint`), a pełne e2e dopiero na końcu, gdy zmiana dotyczy zachowania aplikacji.
- Odpowiadaj zwięźle: co zmieniono, gdzie i dlaczego. Bez powtarzania kodu, który użytkownik widzi w diffie.

## 3. TypeScript

- **Zakaz `any`**, także `as any`, `<any>`, `@ts-ignore` i `@ts-expect-error` bez opisu. Obecnie w kodzie nie ma żadnego `any` i tak ma zostać.
- Zamiast tego:
  - `unknown` z zawężeniem typu (`typeof`, `in`, `instanceof`, type guard jak `isStaffRole`),
  - typy z istniejących definicji (`StaffRole`, typy w `lib/review-types.ts`), unie dyskryminowane, generyki, `satisfies`,
  - dla błędów: `catch (error: unknown)` i `getErrorMessage(error, "komunikat")` z `lib/error-message.ts`.
- Nie osłabiaj `tsconfig.json` ani reguł ESLint, żeby przeszło sprawdzenie. Popraw kod.
- Importy przez alias `@/…`.

## 4. Next.js 16: dynamiczne dane i `await`

Projekt ma włączone `cacheComponents`. Next próbuje prerenderować strony i zgłasza błąd (`encountered the unstable value Date.now()` / `new Date()` / `Math.random()`), gdy komponent serwerowy odczytuje czas, losowość, ciasteczka lub sesję bez sygnału, że jest dynamiczny.

- W komponentach serwerowych (`page.tsx`, `layout.tsx`, async komponenty), które tworzą klienta Supabase, czytają sesję albo używają `Date.now()`, `new Date()` lub `Math.random()`, **najpierw wywołaj `await connection()`** (`import { connection } from "next/server"`). Wzorzec jest w `app/trener/layout.tsx` i `app/login/page.tsx`.
- `params` i `searchParams` to `Promise`, więc zawsze używaj `await`.
- Część dynamiczną strony owijaj w `<Suspense fallback={…}>`, tak jak w istniejących stronach.
- Każda operacja asynchroniczna ma `await` albo świadomie obsłużony `Promise`. Żadnych „wiszących” wywołań Supabase.
- W komponentach klienckich czas i losowość tylko w `useEffect` lub handlerach zdarzeń, nigdy w renderze. Inaczej będzie błąd hydratacji.

## 5. Dane i bezpieczeństwo

### Server Actions: każda akcja w tej kolejności

1. `const supabase = await createClient()` i `supabase.auth.getUser()`. Nigdy `getSession()` do autoryzacji.
2. Pobierz profil i sprawdź: aktywny (`is_active !== false`), właściwa rola, `club_id`.
3. Sprawdź uprawnienia do konkretnego obiektu: przynależność do klubu, przypisanie w `team_coaches` z `revoked_at IS NULL`, rola na treningu (`lib/training-access.ts`).
4. Waliduj wejście: typy, zakresy, długości, format UUID i dat. Reguły zawodników są w `lib/player-validation.ts`.
5. Dopiero potem odczyt lub zapis. **Każde zapytanie filtruje po `club_id`** (multi-tenancy) i po ID obiektu.
6. Zwracaj `{ success: true, … }` albo `{ success: false, error: "polski komunikat" }`. Bez rzucania surowych błędów bazy do UI i bez stack trace'ów.

### `supabase` vs `supabaseAdmin`

- `supabase` (sesja, działa RLS) to domyślny klient.
- `supabaseAdmin` (`service_role`, omija RLS) wolno użyć **tylko** w Server Actions i plikach `server-only`, **po** sprawdzeniu uprawnień z kroków 1–3, z filtrem `club_id`. Nigdy w komponentach klienckich ani w plikach importowanych przez klienta.
- **Nie zmieniaj klienta w istniejących funkcjach** (`supabaseAdmin` ↔ `supabase`) bez zgody użytkownika. Wybór zależy od polityk RLS. Przykład: przełączenie odczytów w `getEvaluationComparisonAction` na klienta sesji (b2dbcb8) zepsuło porównanie ocen trenerowi prowadzącemu, bo RLS go nie obejmuje.

### Reguły biznesowe, których nie wolno osłabiać

- Koordynator **tylko czyta** oceny, nigdy ich nie zmienia (`allowCoordinator: false`, RLS `is_coach_of_training`).
- Ocenę wystawia trener prowadzący, a drugi trener zapisuje osobną `evaluation_reviews`.
- Dane jednego klubu nigdy nie są widoczne dla innego.

### Sekrety i dane osobowe

- Nie loguj, nie zwracaj do klienta i nie commituj kluczy ani tokenów (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `BREVO_API_KEY`, `GITHUB_ISSUES_TOKEN`). Prefiks `NEXT_PUBLIC_` tylko dla wartości jawnych.
- Danych osobowych (imię, nazwisko, e-mail, dane dzieci, zdrowie, samopoczucie) nie wysyłaj do zewnętrznych usług (GitHub Issues, Gemini, logi) ponad to, co już jest i co jest konieczne.
- Nie osłabiaj nagłówków bezpieczeństwa w `proxy.ts` (CSP, `X-Frame-Options`, `Permissions-Policy`) bez zgody.
- Nigdy nie łącz się z produkcyjną bazą z testów, skryptów ani `seed`. Testy działają wyłącznie na lokalnym Supabase.

### Baza danych i migracje

- **Pliki w `supabase/migrations/`, które są już w `main`, są nienaruszalne**: nie edytuj, nie przenoś, nie usuwaj ich. Każda zmiana schematu, polityk RLS i funkcji to **nowa** migracja: `npx supabase migration new <opis>`.
- `supabase/migrations_archive/` jest tylko do odczytu.
- Każda nowa tabela ma `club_id`, włączone RLS i polityki. Funkcje `SECURITY DEFINER` mają `SET search_path = public`.
- Nie zmieniaj polityk RLS ani funkcji pomocniczych (`get_auth_role`, `get_auth_club_id`, `is_coach_of_*`) bez zgody i bez testu w `e2e/api/rls.spec.ts`.
- Nigdy nie uruchamiaj `db push --remote`. Wysłanie na produkcję robi człowiek, po scaleniu PR-a.

## 6. Styl graficzny FORMY (Pitch / neo-brutalizm, ADR 0006)

Nowe i zmieniane elementy mają wyglądać, jakby były w aplikacji od początku.

- **Tylko tokeny** z `app/globals.css`: `primary`, `pitch`, `pitch-deep`, `chalk`, `bib`, `minus`/`zero`/`plus`, `card`, `muted`, `foreground`, `background`, `border`. Mieszanie kolorów przez `color-mix(in oklch, …)`. **Nigdy** `hsl(var(--…))`, kolory hex ani nowe palety.
- **Obramowania:** `border-2`, aktywne `border-foreground`, w spoczynku `border-foreground/15–30`.
- **Cienie** twarde, bez rozmycia: `shadow-[2px_2px_0_0_var(--foreground)]`, na hover 3–5 px. Uniesienie i wciśnięcie przez klasę `.lift`. Karty: `.print-card`.
- **Typografia:** nagłówki i etykiety `font-heading` (Barlow Condensed) wielkimi literami, dane i etykiety techniczne `font-mono`.
- **Zaokrąglenia** małe (`rounded-md`/`lg`/`xl`), a `rounded-full` tylko dla okrągłych przycisków pływających.
- **Gotowe wzorce:**
  - przycisk „wróć” → `BackLink`,
  - mała akcja w treści → `ActionChip`,
  - stopka klikalnej karty → `CardCta`,
  - przyciski → `Button` z `components/ui/button.tsx` (nie zmieniaj istniejących wariantów, możesz dodać nowy),
  - motyw boiska → `.mow-stripes`, `PitchArt`, `.flag-cloth`.
- **Zakazane:** glassmorphism, rozmyte cienie (`shadow-lg/xl`), neony, poświaty, gradienty wielokolorowe, nowe biblioteki UI i animacji.
- **Animacje:** 150–300 ms, tylko CSS. Zawsze obsłuż `prefers-reduced-motion: reduce`. Efekty hover tylko w `@media (hover: hover)`.
- **Telefon:**
  - cele dotyku ≥ 40 px (pływające ≥ 44 px),
  - brak poziomego przewijania na 320 px,
  - `env(safe-area-inset-bottom)` dla elementów `fixed`,
  - układ działa przy powiększeniu tekstu 1.6×.
- **Motywy i dostępność:**
  - sprawdzaj jasny i ciemny motyw (`.darktheme` na `<html>`) oraz tryby widzenia barw (`Dark-Mode.md`),
  - kontrast tekstu ≥ 4.5:1,
  - nie zmieniaj istniejących `aria-label` ani tekstów przycisków, bo opierają się na nich testy e2e i czytniki ekranu.

## 7. Spójność z istniejącym kodem

- Przed napisaniem nowego kodu znajdź podobny istniejący fragment i naśladuj go: nazewnictwo (`…Action` dla Server Actions), strukturę zwracanych obiektów, obsługę błędów i klasy Tailwind.
- Nie refaktoryzuj, nie zmieniaj nazw, nie formatuj ponownie ani nie „porządkuj” kodu poza zakresem zadania.
- Nie dodawaj zależności (`npm install`) bez zgody.
- Nie zmieniaj publicznych sygnatur Server Actions ani kształtu zwracanych danych, jeśli korzystają z nich inne komponenty. Najpierw sprawdź użycia wyszukiwaniem.
- Nie zmieniaj ani nie usuwaj testów, żeby przeszły. Test zmieniasz tylko wtedy, gdy zachowanie zmienia się celowo, i piszesz o tym wprost.
- Naprawiony błąd zabezpiecz nowym testem regresyjnym w `e2e/` (wzorce w `e2e/staff/comparison.spec.ts` i `e2e/api/rls.spec.ts`).

## 8. Zapytaj najpierw

Zanim zaczniesz, zapytaj użytkownika, gdy zmiana:

- dotyczy bazy (migracje, RLS, funkcje SQL), autoryzacji, ról lub `proxy.ts`,
- zmienia klienta Supabase w istniejącej funkcji albo logikę uprawnień,
- usuwa lub przenosi pliki, zmienia strukturę katalogów lub konfigurację (`next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `playwright.config.ts`, `.github/workflows/`),
- dodaje zależność albo usługę zewnętrzną,
- wymaga wyboru między kilkoma sensownymi rozwiązaniami albo wykracza poza to, o co poproszono.

Pytaj konkretnie: co chcesz zmienić, dlaczego i jaka jest alternatywa. W pozostałych przypadkach działaj bez zbędnych pytań.

## 9. Po skończonej pracy: sprawdzenie

Uruchom i popraw wszystko, co zgłoszą:

```bash
npm run lint
npx tsc --noEmit
```

Do tego:

- zmiana zachowania, UI, akcji lub bazy → `npm run test:e2e` (wymaga Dockera i lokalnego Supabase),
- nowa migracja → najpierw `npm run db:test`.

Jeśli nie możesz czegoś uruchomić (brak Dockera, środowiska), powiedz to wprost. Nie twierdź, że testy przeszły.

## 10. Raport dla użytkownika

Na końcu krótko i czytelnie, po polsku:

1. **Co zmieniono:** pliki i jedno zdanie o każdej zmianie.
2. **Dlaczego:** jeśli nie wynika to wprost z zadania.
3. **Sprawdzenie:** wynik `lint`, `tsc` i testów, ewentualnie czego nie udało się sprawdzić.
4. **Do decyzji lub ryzyka:** rzeczy zauważone, ale niezmienione (poza zakresem), i wymagane kroki ręczne, np. `db push --remote` po scaleniu.

## 11. Git i commity

- **Commituj i pushuj tylko na wyraźną prośbę użytkownika.**
- Nigdy nie commituj bezpośrednio na `main`. Praca idzie na gałęzi (`feat/…`, `fix/…`, `ui/…`, `test/…`, `chore/…`) i trafia do `main` przez PR z zielonym checkiem E2E.
- Format **Conventional Commits** z opisem po polsku, w trybie rozkazującym lub opisowym, jak w historii repo:

  ```
  <typ>(<zakres>): <krótki opis>

  [opcjonalnie: co i dlaczego, w punktach]
  ```

  - Typy: `feat`, `fix`, `refactor`, `perf`, `style`, `test`, `docs`, `chore`, `ci`, `build`, `revert`.
  - Zakresy w użyciu: `trener`, `admin`, `koordynator`, `ankieta`, `asystent`, `ui`, `a11y`, `db`, `auth`, `e2e`, `ci`, `deps`.
  - Przykłady: `fix(db): stały search_path dla funkcji`, `feat(ui): BackLink w panelu koordynatora`.
  - Zmiana łamiąca zgodność: `!` po zakresie i sekcja `BREAKING CHANGE:` w treści.
- Jeden commit to jedna logiczna zmiana. Nie mieszaj migracji, UI i testów w jednym commicie, jeśli da się je rozdzielić.
- Nigdy nie dodawaj siebie do coauthorów.
- Nigdy nie commituj: `.env*`, `e2e/.auth/`, `playwright-report/`, `test-results/`, `supabase/snippets/`, `.next/` ani kluczy.
