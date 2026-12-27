# Zmiany Jana: na co zwrócić uwagę

Plik prowadzi Jan i aktualizuje go w każdym swoim PR. Zawiera listę zmian oraz miejsca, w których moje zmiany dotykają Twojego kodu albo od niego zależą. Najnowsze wpisy są na górze.

Ostatnia aktualizacja: 27.12.2026.

## Do zrobienia lub decyzji po Twojej stronie

- [ ] **Pytanie o zakres etapu 1 (lista obecności i podpowiedzi wiekowe):** w `docs/zespol/ZADANIA_Jan.md` (tydzień 3) mam listę obecności (`lib/attendance.ts`, widok z drukiem, baner 24 h) i podpowiedzi wiekowe w edytorze. `docs/SPEC_konspekty_etap1.md` (sekcja 1) wymienia jednak „eksport listy obecności” i „podpowiedzi wiekowe” w części „Poza etapem 1 (nie zaczynać)”. Napisz, czy mam je robić przed zamrożeniem 15 stycznia. Do tego czasu ich nie zaczynam i uzupełniam testy modułu z SPEC §7.
- [ ] **Teksty strony głównej opisują Twoje funkcje (strona główna, `components/landing/copy.ts`):** jeśli zmienisz nazwę przycisku „Dodaj szkoleniowca” albo „Włącz powiadomienia”, treść powiadomienia „Trening się skończył. Oceń skład.”, pytania ankiety, ważność linku do ankiety (doba) albo działanie asystenta bez zgody na AI, daj znać albo popraw tekst w `copy.ts`. Strona nie może opisywać funkcji, których nie ma.
- [ ] **Brakujące testy z SPEC §7, które zależą od Twoich części:** „jeden blok z biblioteki”, „koordynator widzi panel gotowości z treningiem bez konspektu” i „pytanie o cel tylko na treningu z konspektem”. Wybór z biblioteki i karta pytania o cel są już w `main`, więc te dwa testy mogę dopisać. Panelu gotowości dla koordynatora nadal nie widzę w kodzie.
- [ ] **Rozwiązywanie konfliktów w `e2e/staff/session-plan.spec.ts`:** moje PR-y często dopisują testy na końcu tego pliku. Przy rozwiązywaniu konfliktu zostaw testy z obu stron. Przy scalaniu #46 wypadły dwa testy z #45 (przywrócone w #48).
- [ ] **Autozapis a eksport PDF (#47):** strona druku czyta konspekt z bazy. Jeśli trener kliknie „Eksportuj PDF” przed upływem 1,5 s od ostatniej zmiany, ta zmiana nie trafi do PDF. Możesz przed przejściem wymusić zapis w edytorze. To Twój plik, więc zostawiam decyzję Tobie.
- [ ] **Odstęp u góry wydruku (#46):** `CoachShell` ma górny odstęp pod stały nagłówek. Na wydruku nagłówek jest ukryty, ale odstęp zostaje (ok. 2 cm). Wystarczy `print:pt-0` przy kontenerze treści w `components/coach/coach-shell.tsx`.
- [ ] **Menu admina u master admina (#44):** przy szerokości ok. 768–860 px menu z dodatkowym linkiem „Master Admin” może się nie mieścić. Tak było już przed moją zmianą. Możliwe rozwiązanie: menu poziome dopiero od `lg`.

## PR-y

### Strona główna tłumaczy całą Formę (gałąź `feat/strona-glowna`)

- Nowe sekcje: `#funkcje`, `#konspekty` (z makietą konspektu i schematem w SVG), `#ankieta`, `#asystent`, `#telefon`, `#dane` i końcowe wezwanie. `#przebieg` ma 5 kroków, a `#role` nowe opisy. `#skala` i `#rola-danych` bez zmian.
- Każda sekcja jest osobnym komponentem w `components/landing/sections/`, a teksty są w `components/landing/copy.ts`. `pitch-home.tsx` tylko składa sekcje i nie jest już komponentem klienckim. Przewijanie do sekcji robi mały komponent `ScrollLink`.
- `NAV` w nagłówku: Funkcje, Konspekty, Skala, Asystent, Dla kogo. Pozycji „Przebieg” już nie ma w menu (sekcja zostaje).
- `app/page.tsx`: nowy opis i `featureList` w JSON-LD. `/jak-dziala`: sekcje Konspekt, Ankieta i Asystent oraz poprawiony opis ankiety (wcześniej mówił o dwóch pytaniach).
- **Do sprawdzenia:** `#rola-danych` nadal mówi „zmęczenie i zadowolenie z treningu”. Instrukcja kazała zostawić tę sekcję bez zmian, ale ankieta ma teraz cztery pytania.
- Bez zmian w bazie, akcjach i panelach. Bez nowych zależności.

### #50 Test „Oznacz jako gotowy” w profilu PZPN (scalony)

- `e2e/staff/session-plan.spec.ts`: test z SPEC §7. Pusty konspekt → „Oznacz jako gotowy” pokazuje brakujące pola (cel, sprzęt, blok w każdej części) i status zostaje „szkic”. Po uzupełnieniu pól status zmienia się na „gotowy”, a w bazie jest `status = ready` i `ready_at`.
- Test opiera się na tekstach z Twojego edytora: „Uzupełnij wymagane pola, aby oznaczyć konspekt jako gotowy.”, „Uzupełnij cel konspektu.”, „Uzupełnij sprzęt.”, „Dodaj blok do tej części.”, „Status: szkic/gotowy”. **Jeśli je zmienisz,** popraw też test.
- Kod aplikacji się nie zmienia.

### #48 Przywrócenie testów z #45 (scalony)

- `e2e/staff/session-plan.spec.ts`: wracają testy „karta treningu pokazuje stan konspektu: brak, gotowy i szkic” i „przy wyłączonym module nie ma znacznika ani przycisku konspektu”, które wypadły przy scalaniu #46. Kod aplikacji się nie zmienia.
- Aktualizacja tego pliku po scaleniu #45, #46 i #47.

### #47 Przycisk „Eksportuj PDF” w edytorze (scalony)

- `components/session-plans/editor/session-plan-editor.tsx` (Twój plik): pod sekcjami edytora jest `ActionChip` „Eksportuj PDF”, który prowadzi do `/trener/<id>/konspekt/druk?drukuj=1`. Widzą go wszyscy, także w trybie tylko do odczytu (SPEC 5.2).
- Test E2E sprawdza, że trener i koordynator po kliknięciu trafiają na stronę druku i otwiera się okno drukowania.
- **Uwaga:** opisany wyżej autozapis.

### #46 Strona druku konspektu w układach FORMA i PZPN (scalony)

- Nowa akcja `getSessionPlanPrintDataAction` w `app/actions/session-plan-print.ts`. Dostęp i treść konspektu bierze z Twojej `getSessionPlanForTrainingAction`.
- **Jeśli zmienisz** uprawnienia albo kształt danych zwracanych przez `getSessionPlanForTrainingAction` (`training`, `plan`), zmiana obejmie też druk. Testy druku w `e2e/staff/session-plan.spec.ts` to wychwycą.
- Nazwisko trenera prowadzącego (`profiles.full_name`) i herb (`clubs.logo_url`) idą przez klienta sesji, czyli przez RLS. Po zawężeniu polityk dla `profiles` albo `clubs` w wydruku pojawi się „—” zamiast nazwiska.
- Herb jest wyświetlany przez `next/image`. `next.config.ts` dopuszcza tylko `**.supabase.co`, więc lokalnie herb się nie pokaże (tak samo jak w `/admin/sezony`).
- Profil Standard drukuje tylko układ FORMA i nigdzie nie pokazuje słowa „PZPN” (SPEC §4).

### #45 Znacznik konspektu na karcie treningu (scalony)

- `getSessionPlanStatusesAction` (Twój plik) zwraca teraz `"none"` dla treningu bez konspektu. Wcześniej zwracała `"draft"`. Nowy typ to `TrainingSessionPlanStatus` w `lib/session-plan-types.ts`.
- **Jeśli użyjesz tej akcji gdzie indziej,** obsłuż stan `"none"`.
- `components/coach/training-board.tsx` (Twój plik): osobny `useEffect` pobiera ustawienia modułu i statusy konspektów, czyli dwa dodatkowe zapytania po załadowaniu listy. `loadData` się nie zmieniło.
- `app/trener/[trainingId]/page.tsx`: przycisk „Konspekt” jest widoczny tylko przy włączonym module. Strona wywołuje teraz `await connection()`.

### #44 Link „Szkolenie” w menu admina (scalony)

- `components/admin/admin-navbar.tsx` (Twój plik): nowa pozycja w `NAV_LINKS`. Odstęp między linkami w przedziale 768–1023 px zmniejszyłem z `gap-3` na `gap-1`.

### #43 Style do druku (scalony)

- W `app/globals.css` jest sekcja „DRUK I PDF”. Na wydruku ukrywa elementy po klasach i `aria-label`: `nav`, `header` z nawigacją, `.a11y-dock`, `.assistant-fab`, `section[aria-label="Asystent FORMA"]`, przyciski „Zgłoś błąd” i „Zaproponuj zmianę”, `aside[aria-label="Instalacja aplikacji FORMA"]`, okna dialogowe i ozdobne `PitchArt`.
- **Jeśli zmienisz** te klasy albo `aria-label`, popraw też selektory w `globals.css`, inaczej element pojawi się na wydruku.
- Wariant `dark:` (`@custom-variant` na górze pliku) nie działa przy druku, bo wydruk jest zawsze jasny. Na ekranie bez zmian.
- `.print-card` na wydruku dostaje czarne obramowanie i nie dzieli się między stronami.

### #42 Sekcja „Szkolenie” w panelu admina (scalony)

- `app/admin/szkolenie/*`: przełącznik „Konspekty treningów” i wybór profilu. Zapis przez Twoją `updateTrainingSettingsAction`.
