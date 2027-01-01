# FORMA

Wielodostępna aplikacja webowa (SaaS) dla akademii i klubów piłkarskich: treningi, konspekty zajęć, oceny zawodników po treningu, ankiety samopoczucia i analityka. Wiele klubów działa w jednej instancji, a każdy widzi wyłącznie swoje dane.

Aplikacja działa w przeglądarce i jako PWA (instalacja na telefonie, powiadomienia push).

---

## Najważniejsze moduły

| Panel | Ścieżka | Zakres |
| :--- | :--- | :--- |
| Trener | `/trener` | Treningi, konspekt (edytor, szablony, biblioteka, import, edytor schematów), szybka ocena, druga ocena, analiza, ankiety |
| Koordynator | `/koordynator` | Przegląd treningów i ocen, profil zawodnika, biblioteka ćwiczeń i szablonów |
| Administrator klubu | `/admin` | Sztab (zaproszenia e-mail), drużyny, zawodnicy (kreator listy, import CSV), sezony, boiska, ustawienia szkolenia |
| Master admin | `/master-admin` | Zakładanie klubów, globalny dziennik audytu, zgłoszenia błędów |
| Zawodnik / rodzic | `/ankieta/[token]` | Ankieta po treningu z jednorazowego linku, bez konta |

Dodatkowo: asystent AI z wiedzą o aplikacji dla każdej roli (Azure OpenAI w pilotażu), odpowiedzi lokalne i komendy, przypomnienia push wysyłane przez `pg_cron`.

---

## Stack

| Warstwa | Technologia |
| :--- | :--- |
| Framework | Next.js 16 (App Router, Turbopack, `cacheComponents`), React 19 |
| Język | TypeScript 5 (strict, bez `any`) |
| Backend | Server Actions (`app/actions/`), Route Handlers (`app/api/`), `proxy.ts` |
| Dane | Supabase: PostgreSQL z Row Level Security, Auth, Storage |
| Zadania w tle | `pg_cron`, `pg_net`, Vault (powiadomienia co 15 minut) |
| PWA i push | `app/manifest.ts`, `public/sw.js`, `web-push` (VAPID) |
| Interfejs | Tailwind CSS 4, shadcn / Base UI, Lucide, Recharts, Zustand |
| Import dokumentów | `mammoth` (.docx), `pdfjs-dist` (PDF), czytane wyłącznie w przeglądarce |
| Integracje | Azure OpenAI (pilotaż), Brevo (e-mail), GitHub REST API (zgłoszenia błędów) |
| Testy | Playwright (E2E), `node:test` + `tsx` (jednostkowe), ESLint 9 |

---

## Architektura w skrócie

- **Izolacja klubów w bazie.** Każda tabela domenowa ma `club_id`, RLS jest włączone na wszystkich tabelach. Funkcje RPC działają jako `SECURITY INVOKER` z ustawionym `search_path`.
- **Każda akcja serwera sprawdza uprawnienia** (tożsamość, rola, `is_active`, klub), niezależnie od RLS i od tego, co pokazuje interfejs.
- **Klucz `service_role`** (`supabaseAdmin`) tylko w modułach serwerowych; zapytania przez niego zawsze filtrują `club_id`.
- **Konspekt** zapisywany w jednej transakcji przez `save_session_plan` (plan, bloki, grafiki, schemat); kolejność bloków to klucz unikalny `DEFERRABLE INITIALLY DEFERRED`.
- **Grafiki ćwiczeń** w prywatnym buckecie `session-plan-images`, folder = `club_id`, odczyt przez podpisane URL-e (1 h).
- **Powiadomienia:** `pg_cron` → `pg_net` → `POST /api/cron/notifications` (sekret `CRON_SECRET`, porównanie `timingSafeEqual`) → `web-push`. Rezerwacja wpisu w `notification_log` przed wysyłką chroni przed duplikatami.
- **Asystent AI:** dostawca ustawiony w `lib/ai/config.ts`; w pilotażu Azure OpenAI, a imiona i nazwiska zawodników są pseudonimizowane przed wysłaniem.

Decyzje architektoniczne: `docs/adr_0001` … `docs/adr_0010`.

---

## Uruchomienie lokalne

Wymagania: Node.js LTS (tak jak w CI), Docker Desktop (lokalny Supabase).

```bash
npm ci
npx supabase start            # lokalny Supabase w Dockerze
npm run db:test               # migracje od zera + seed + konta testowe
npm run dev                   # http://localhost:3000
```

Na Windowsie, jeśli start wisi na kontenerze analityki: `npx supabase start -x vector,logflare`.

Nową migrację nakłada się lokalnie przez `npm run db:test` (pełny reset) albo `npx supabase migration up` (bez kasowania danych).

### Zmienne środowiskowe

Lokalnie w `.env.local` (nie commitować). Wartości z prefiksem `NEXT_PUBLIC_` trafiają do przeglądarki, więc tylko one mogą być jawne.

| Zmienna | Opis |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Projekt Supabase i klucz publiczny |
| `SUPABASE_SERVICE_ROLE_KEY` | Klucz administracyjny, **tajny** |
| `NEXT_PUBLIC_APP_URL` | Adres produkcyjny z `https://`, bez ukośnika na końcu (sitemap, linki kanoniczne, e-maile) |
| `AZURE_OPENAI_ENDPOINT` | Endpoint zasobu Azure OpenAI |
| `AZURE_OPENAI_API_KEY` | Klucz Azure OpenAI, **tajny** |
| `AZURE_OPENAI_DEPLOYMENT` | Nazwa wdrożenia (pilotaż: `gpt-4.1-mini`) |
| `AZURE_OPENAI_API_VERSION` | Wersja API Azure OpenAI |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Nieużywane w trybie pilotażu; kod Gemini zostaje do ręcznego przywrócenia |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push; klucz prywatny **tajny**, kluczy nie zmieniać (unieważnia subskrypcje) |
| `CRON_SECRET` | Autoryzacja crona, **tajny**; ta sama wartość w Supabase Vault |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | E-maile (zaproszenia, reset hasła) |
| `GITHUB_ISSUES_TOKEN`, `GITHUB_ISSUES_REPO` | Opcjonalne zgłoszenia błędów; repozytorium **musi być prywatne** |
| `NEXT_PUBLIC_ENABLE_SW_DEV` | `1` włącza Service Worker w trybie dev |
| `AI_DRY_RUN`, `PUSH_DRY_RUN` | Tryb testowy bez wywołań dostawcy AI / bez wysyłki push |

---

## Testy

```bash
npm run lint
npx tsc --noEmit
npm run test:unit             # parsery, import, walidacja schematów (node:test)
npm run test:e2e              # Playwright, wymaga lokalnego Supabase i db:test
npm run test:e2e:ui           # tryb interaktywny
```

Projekty Playwright: `public` (strony publiczne, SEO, ankieta), `mobile` (Pixel 7), `setup` → `staff` (panele ról, konspekty, import, edytor schematów), `api` (RLS między klubami, cron, mapa asystenta).

**Testy nigdy nie działają na produkcji**, tylko na lokalnym Supabase.

CI (GitHub Actions, workflow „E2E”) przy każdym pull requeście stawia lokalny Supabase z migracji, tworzy konta testowe i uruchamia testy jednostkowe oraz E2E.

---

## Zasady pracy

- Gałąź z aktualnego `main` → pull request → zielone E2E → merge. Bez commitów bezpośrednio do `main`.
- Commity w formacie Conventional Commits po polsku, np. `feat(konspekty): import z Worda`.
- **Baza:** migracje zmienia tylko opiekun bazy. Migracji, które są w `main` lub na produkcji, nie edytuje się; każda zmiana to nowy plik. Na produkcję schemat wypycha człowiek, po merge'u:
  ```bash
  npx supabase db push --remote --dry-run
  npx supabase db push --remote
  ```
- Nie commitować: `.env*`, `e2e/.auth/`, `playwright-report/`, `test-results/`, `supabase/snippets/`, kluczy.
- Zmiana funkcji, napisu w UI lub uprawnień wymaga aktualizacji wiedzy asystenta w `docs/asystent/`.
- Reguły dla asystentów AI (Claude, Gemini, Copilot, Cursor): `AGENTS.md`.

---

## Struktura projektu

```text
app/
  actions/          Server Actions (16 modułów: coach, session-plans, assistant, notifications…)
  api/cron/         Endpoint powiadomień wywoływany przez pg_cron
  admin/ trener/ koordynator/ master-admin/   Panele ról
  ankieta/          Publiczne ankiety (token)
  manifest.ts robots.ts sitemap.ts opengraph-image.tsx
components/
  session-plans/    Edytor konspektu, import, druk PDF, grafiki
  drill-diagram/    Edytor schematów ćwiczeń (SVG)
  coach/ coordinator/ admin/ assistant/ pwa/ ui/
lib/
  assistant/        Mapa aplikacji, FAQ, zgoda na AI
  session-plan-import/   Parser tekstu, odczyt .docx i PDF, walidacja odpowiedzi AI
  drill-diagram/    Model i walidacja sceny schematu
  roster-parser.ts  Kreator listy zawodników (bez AI)
  push.ts           Wysyłka Web Push
store/              Zustand (ocena, ankieta)
supabase/migrations/   Schemat bazy (odtwarzalny od zera)
e2e/                Testy Playwright (public, staff, api, fixtures)
docs/               ADR, specyfikacje modułów, wiedza asystenta, zadania zespołu
scripts/            Seed kont testowych, ewaluacja asystenta
public/             sw.js, ikony PWA, worker pdf.js
```

---

## Licencja

Projekt objęty licencją zastrzeżoną na rzecz autorów platformy FORMA. Wszelkie prawa zastrzeżone.
