# FORMA: aplikacja na telefon (PWA) i powiadomienia push

Specyfikacja dla asystenta. Obowiązuje razem z `AGENTS.md`. Dwa osobne PR-y:

- **PR A, PWA:** FORMA instaluje się na ekranie głównym jak aplikacja. Mało pracy, nic nie psuje, wchodzi przed feriami.
- **PR B, powiadomienia:** subskrypcje, wysyłka i pierwsze trzy rodzaje powiadomień. Przed feriami, jeśli zdążymy; inaczej w pierwszym tygodniu ferii.

Gałęzie: `feat/pwa`, potem `feat/powiadomienia`.

---

## PR A: PWA

### Gotowe pliki (w paczce)

| Plik | Co robi |
|---|---|
| `app/manifest.ts` | manifest: nazwa, ikony, `display: "standalone"`, `start_url: "/login"` (zalogowany trafia od razu do swojego panelu) |
| `public/sw.js` | service worker: tylko odbiór powiadomień i kliknięcie w nie. **Bez cache'owania stron**, żeby nikt nie utknął na starej wersji aplikacji |
| `public/icons/*.png` | ikony 192, 512, maskowalna 512, `apple-touch-icon` 180 i znaczek powiadomień 96, z obecnego `app/icon.svg` |

### Do zrobienia przez asystenta

1. **`app/layout.tsx`**: dopisz do `metadata` i dodaj `viewport`:
   ```ts
   export const metadata: Metadata = {
     // …istniejące title i description bez zmian
     applicationName: "FORMA",
     appleWebApp: { capable: true, title: "FORMA", statusBarStyle: "default" },
     icons: { apple: "/icons/apple-touch-icon.png" },
   };

   export const viewport: Viewport = {
     themeColor: [
       { media: "(prefers-color-scheme: light)", color: "#174c35" },
       { media: "(prefers-color-scheme: dark)", color: "#0f2a1f" },
     ],
   };
   ```
2. **`proxy.ts`**: **obowiązkowe.** Teraz każdy adres spoza listy publicznych tras przekierowuje niezalogowanego na `/login`, więc telefon nie pobrałby manifestu ani service workera. Dopisz do `matcher` wyjątki `manifest.webmanifest` i `sw.js`:
   ```ts
   matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
   ```
   CSP nie wymaga zmian: `default-src 'self'` obejmuje service workera i manifest z własnej domeny.
3. **Rejestracja service workera:** mały komponent kliencki `components/pwa/service-worker-register.tsx`, który w `useEffect` wywołuje `navigator.serviceWorker.register("/sw.js")`, tylko gdy przeglądarka to wspiera. Wpięty w `app/layout.tsx` obok `ThemeToggle`. Bez rejestracji w trybie `next dev`, chyba że ustawiono `NEXT_PUBLIC_ENABLE_SW_DEV=1`, żeby nie przeszkadzał w pracy.
4. **Podpowiedź instalacji** `components/pwa/install-hint.tsx`, widoczna tylko w panelach sztabu, nie na stronie publicznej:
   - Android i Chrome: przycisk „Zainstaluj FORMĘ” (zdarzenie `beforeinstallprompt`),
   - iPhone w Safari, gdy aplikacja nie jest zainstalowana (`navigator.standalone !== true` i brak `display-mode: standalone`): krótka instrukcja „Udostępnij → Dodaj do ekranu początkowego”,
   - przycisk „Nie teraz” ukrywa podpowiedź na 30 dni (`localStorage` w `try/catch`),
   - styl FORMY (`ActionChip` albo karta `border-2`), nie zasłania przycisków pływających.

### Testy (PR A)

- `e2e/public/pwa.spec.ts`: bez logowania `GET /manifest.webmanifest` zwraca 200 z `name`, `start_url`, `display: "standalone"` i ikoną 512; `GET /sw.js` zwraca 200; każda ikona z manifestu zwraca 200.
- Ręcznie: Chrome DevTools → Application → Manifest bez błędów; instalacja na Androidzie i iPhonie, uruchomienie z ikony otwiera FORMĘ bez paska przeglądarki.

---

## PR B: powiadomienia push

### Jak to działa

1. Użytkownik stuka „Włącz powiadomienia”, a przeglądarka pyta o zgodę. Na iPhonie działa to **tylko** w aplikacji zainstalowanej na ekranie głównym i tylko po stuknięciu.
2. Przeglądarka zwraca „subskrypcję” (adres i klucze), którą zapisujemy w bazie.
3. Serwer wysyła powiadomienie biblioteką `web-push`, podpisane kluczami VAPID. Telefon pokazuje je nawet przy zamkniętej aplikacji.

### Zależność i klucze

- `npm install web-push` i `npm install -D @types/web-push`. **Zatwierdzone przez Wiktora** (wyjątek od zasady „bez nowych zależności”).
- Klucze: `npx web-push generate-vapid-keys`. Zmienne środowiskowe:
  - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (jawny),
  - `VAPID_PRIVATE_KEY` (**sekret**),
  - `VAPID_SUBJECT=mailto:<adres kontaktowy FORMY>`,
  - `CRON_SECRET` (**sekret**, losowy ciąg, do zabezpieczenia wywołań harmonogramu).
- Brak kluczy = powiadomienia wyłączone, a przycisk się nie pokazuje. W testach E2E i w CI klucze są puste, w `playwright.config.ts` dopisz je do `webServer.env` jako `""`.

### Baza: nowa migracja `push_powiadomienia` (robi Wiktor)

```sql
CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (char_length(endpoint) <= 1000),
  p256dh text NOT NULL CHECK (char_length(p256dh) <= 200),
  auth text NOT NULL CHECK (char_length(auth) <= 100),
  user_agent text CHECK (char_length(user_agent) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz
);

CREATE TABLE public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  evaluate_reminder boolean NOT NULL DEFAULT true,
  plan_draft_reminder boolean NOT NULL DEFAULT true,
  readiness_digest boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Dziennik wysyłek: jedno powiadomienie danego rodzaju o danym obiekcie dla danej osoby
CREATE TABLE public.notification_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('evaluate_reminder', 'plan_draft_reminder', 'readiness_digest', 'test')),
  ref_key text NOT NULL CHECK (char_length(ref_key) <= 100),
  sent_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, ref_key)
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;

-- Każdy widzi i zmienia tylko swoje subskrypcje i ustawienia
CREATE POLICY "Own push subscriptions" ON public.push_subscriptions FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND club_id = public.get_auth_club_id());
CREATE POLICY "Own notification preferences" ON public.notification_preferences FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
-- notification_log: bez polityk dla authenticated; zapisuje i czyta tylko serwer (service_role)

REVOKE ALL ON public.push_subscriptions, public.notification_preferences, public.notification_log FROM anon;
```

### Kod

| Plik | Co robi |
|---|---|
| `lib/push.ts` (`import "server-only"`) | konfiguracja `web-push` z kluczy, `sendPushToUser(userId, payload)`: pobiera subskrypcje przez `supabaseAdmin`, wysyła do każdej, przy odpowiedzi 404/410 usuwa nieaktualną subskrypcję, aktualizuje `last_success_at`. Przy `PUSH_DRY_RUN=1` niczego nie wysyła, tylko zapisuje w `notification_log` (do testów) |
| `app/actions/notifications.ts` | `subscribePushAction(subscription)` (walidacja: `endpoint` https, długości kluczy; zapis klientem sesji z `user_id` i `club_id` z profilu), `unsubscribePushAction(endpoint)`, `getNotificationPreferencesAction`, `updateNotificationPreferencesAction` |
| `components/pwa/notification-settings.tsx` | okno `Ustawienia powiadomień` (`SheetDialog`): sekcja `To urządzenie` (stan, `Włącz` / `Wyłącz na tym urządzeniu`, na iPhonie instrukcja instalacji, po włączeniu lokalne powiadomienie przez `registration.showNotification`) oraz sekcja `Co ma przychodzić` (przełączniki per rola zapisywane od razu z optymistyczną zmianą) |
| `app/api/cron/notifications/route.ts` | wywoływany co 15 min przez harmonogram; sprawdza nagłówek `Authorization: Bearer ${CRON_SECRET}` (porównanie odporne na timing), bez niego 401; wybiera i wysyła powiadomienia z `tag: "${kind}:${refKey}"`, `renotify: false`, `timestamp`, `lang: "pl"` (niżej) |

Przycisk powiadomień trafia do menu użytkownika w panelu trenera i koordynatora, obok ustawień konta. Nie na stronę startową panelu.

### Katalog powiadomień (PR katalog)

Obowiązuje cisza nocna: wszystkie selektory zwracają kandydatów wyłącznie między **07:30 a 21:30** (`Europe/Warsaw`). Limit wynosi **4 wysyłki na osobę na dobę** (liczone z `notification_log` bez rodzaju `test`); nadmiar jest pomijany bez rezerwacji w dzienniku, żeby mógł trafić do następnego okna.

| Rodzaj (`kind`) | Kto | Kiedy (`Europe/Warsaw`) | Treść (przykład) | Kliknięcie | `ref_key` | Domyślnie |
|---|---|---|---|---|---|---|
| `upcoming_training` | trener prowadzący | dziś, 1–2 godz. przed `start_time`, status `scheduled` | „U10 Orły: Dziś o 17:00, Boisko A. Konspekt gotowy.” / „Konspekt jest jeszcze szkicem.” / „Brak konspektu.” | `/trener/<id>` (gdy gotowy) lub `/trener/<id>/konspekt` | `<training_id>` | włączone |
| `evaluate_reminder` | trener prowadzący | od 30 min do 6 godz. po `end_time` treningu (również przez północ), gdy nie wszyscy obecni są ocenieni | „U10 Orły: Trening się skończył. Oceń skład.” | `/trener/<id>` | `<training_id>` | włączone |
| `evaluate_followup` | trener prowadzący | dzień po treningu, 9:00–12:00, nieodwołany i `evaluation_status <> 'completed'` | „U10 Orły: Wczorajszy trening nadal nie jest oceniony.” | `/trener/<id>` | `<training_id>:2` | włączone |
| `plan_draft_reminder` | trener prowadzący | dzień przed treningiem, 18:00–21:30, gdy konspekt jest szkicem albo go nie ma (tylko gdy moduł konspektów włączony) | „U16 Sokoły: Jutro o 18:00. Konspekt jest jeszcze szkicem.” | `/trener/<id>/konspekt` | `<training_id>` | włączone |
| `survey_not_sent` | trener prowadzący | ocena zakończona 1–4 godz. temu, brak wierszy `post_training_surveys`, a w ≥1 z 3 poprzednich treningów drużyny ankiety były wysłane | „U10 Orły: Ocena gotowa — nie wysłano jeszcze ankiet samopoczucia.” | `/trener/<id>` | `<training_id>` | włączone |
| `survey_low_response` | trener prowadzący | wczorajszy trening z ankietami, 9:00–12:00, `expires_at > now()`, odpowiedzi < 50% | „U10 Orły: Odpowiedziało 3/10 (do 18:00).” | `/trener/<id>` | `<training_id>` | włączone |
| `signals_digest` | trener prowadzący | zarezerwowane dla PR 2 (sygnały zawodników); przełącznik `player_signals` w ustawieniach | — | — | — | włączone |
| `coordinator_daily` | koordynator | codziennie 19:00–21:30, tylko gdy suma składników włączonych w preferencjach (`daily_unevaluated`, `daily_plans`, `daily_signals`) > 0; zastępuje `readiness_digest` | „2 treningi bez oceny (>24 h), 3 treningi bez konspektu (7 dni).” | `/koordynator` | `YYYY-MM-DD` | włączone |
| `coordinator_weekly` | koordynator | poniedziałek 8:00–11:00 | „Podsumowanie tygodnia: Otwórz panel koordynatora, aby sprawdzić przegląd klubu.” | `/koordynator` | `YYYY-MM-DD` | wyłączone |

**Stary rodzaj `readiness_digest`:** pozostaje w bazie (tabela, `CHECK`, funkcja RPC), ale `/api/cron/notifications` przestaje go wysyłać na rzecz `coordinator_daily`.

**Zasady treści:**
- **Bez danych zawodników.** Żadnych imion, nazwisk, ocen ani informacji o zdrowiu, bo powiadomienie widać na zablokowanym ekranie.
- Nazwa drużyny, godzina i zbiorcze liczby wystarczą.
- Czas według strefy `Europe/Warsaw`.
- `ref_key` = ID treningu (lub `:2` dla ponowienia) albo data `YYYY-MM-DD` (dla podsumowań), więc dzięki `UNIQUE` w `notification_log` nic nie przyjdzie dwa razy, nawet jeśli harmonogram uruchomi się podwójnie.
- Szanuj `notification_preferences`. Brak wiersza = wartości domyślne (`true`, poza `coordinator_weekly = false`).

### Harmonogram (co 15 minut)

Wywołanie `/api/cron/notifications` przez **Supabase `pg_cron` + `pg_net`** (darmowe, niezależne od hostingu), z sekretem w Supabase Vault:

```sql
-- uruchamia Wiktor w panelu Supabase produkcji (SQL Editor), NIE w migracji (zawiera adres produkcji i sekret)
select vault.create_secret('<CRON_SECRET>', 'forma_cron_secret');
select cron.schedule('forma-notifications', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://<adres-produkcji>/api/cron/notifications',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'forma_cron_secret'))
  );
$$);
```

Rozszerzenia `pg_cron` i `pg_net` włącza się w panelu: Database → Extensions. Lokalnie i w CI harmonogramu nie ma. Trasę testuje się bezpośrednim wywołaniem z nagłówkiem.

### Testy (PR B)

- `e2e/api/rls.spec.ts`: trener nie odczyta ani nie usunie subskrypcji innego użytkownika; nie da się zapisać subskrypcji z cudzym `user_id`; `notification_log` jest niedostępny dla zalogowanego użytkownika.
- `e2e/api/cron.spec.ts` (z `PUSH_DRY_RUN=1` w `webServer.env`):
  - bez sekretu 401,
  - z sekretem: trening z seeda zakończony 35 min temu i nieoceniony daje wpis `evaluate_reminder` w `notification_log`,
  - drugie wywołanie nie tworzy duplikatu,
  - trening oceniony nie daje wpisu.
- `tag` ma format `${kind}:${refKey}`, z `renotify: false`, `timestamp` i `lang: "pl"`, żeby kolejne przypomnienie o tym samym obiekcie zastępowało poprzednie zamiast się piętrzyć.
- Ręcznie na prawdziwych telefonach: Android Chrome (przeglądarka i zainstalowana aplikacja), iPhone (zainstalowana aplikacja). Włączenie w `Ustawienia powiadomień` pokazuje lokalne powiadomienie podglądu, a harmonogram wysyła powiadomienia przy zamkniętej aplikacji.

---

## Czego nie robimy w tym etapie

- Powiadomień dla rodziców i zawodników (nie mają kont; osobny temat po feriach).
- Trybu offline z cache'owaniem stron (FORMA ma już kolejkę offline ocen; pełny offline to osobna decyzja).
- E-maili ani SMS-ów jako zamiennika push.
