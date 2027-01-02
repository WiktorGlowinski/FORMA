# Master Admin (`master_admin`)

## Ekrany

### Panel Master Admin (`/master-admin`)
- **`/master-admin` — Panel** (nagłówek: `Master Admin`, podtytuł `Platforma FORMA`)
  - Zakładki: `Przegląd`, `Kluby`, `Powiadomienia`, `AI`, `Błędy`, `Dane`, `Audyt` (z licznikiem wpisów) i `Linki`.
  - **Zakładka `Przegląd`:** stan ostatniego uruchomienia `forma-notifications`, błędy HTTP i timeouty z 24 godzin, wdrożony commit i środowisko Vercel, porównanie migracji produkcyjnej z plikiem z builda oraz status ustawienia zmiennych konfiguracyjnych (bez pokazywania ich wartości).
  - **Zakładka `Kluby`:** zestawienie aktywnych użytkowników, treningów, odsetka ocenionych treningów i zwrotu ankiet, gotowych/wszystkich konspektów oraz subskrypcji push z zakresem 7 lub 30 dni. Zawiera też dotychczasowe zarządzanie klubami i tworzenie pierwszego administratora.
  - **Zakładka `Powiadomienia`:** dzienna liczba wysłanych powiadomień według rodzaju.
  - **Zakładka `AI`:** dzienne wywołania i błędy, tokeny oraz szacowany koszt względem budżetu; stawki są orientacyjne i konfigurowane w `lib/ai/pricing.ts`.
  - **Zakładka `Błędy`:** zdarzenia `server_error` i zgłoszenia błędów użytkowników.
  - **Zakładka `Dane`:** przybliżone rozmiary i liczby wierszy; przycisk usuwa audyt starszy niż 12 miesięcy po potwierdzeniu.
  - **Zakładka `Linki`:** skróty do Supabase, Vercel, GitHub Actions, portalu Azure i Search Console.
  - **Wiadomości push:** administrator platformy może wysłać ogłoszenie z opcjonalnym filtrem klubu i roli; przed wysyłką widzi liczbę odbiorców i urządzeń oraz potwierdza operację.
  - **Zakładka `Przegląd` zachowuje sekcję `Ostatni audyt`:** 5 najnowszych wpisów i przycisk `Pełny dziennik ({liczba})`.
  - **Zakładka `Błędy`:** zgłoszenia mają rozwijany opis, wybór statusu (`Nowe`, `W toku`, `Rozwiązane`, `Odrzucone`), pole `Notatka administratora`, przycisk `Zapisz`, linki `Adres strony` / `Otwórz zrzut ekranu` i ewentualny link `GitHub #{numer}`.
  - **Zakładka `Kluby`:**
    - Sekcja `Nowy klub`: pola `Nazwa klubu`, `slug-klubu`, `Imię i nazwisko pierwszego admina`, `admin@klub.pl`, podgląd `Zaproszenie trafi na: …`, przycisk `Utwórz klub i wyślij zaproszenie`. Gdy e-mail nie wyjdzie, pojawia się link z przyciskami `Skopiuj link` i `Wyślij ponownie`.
    - Lista klubów z kolumną `Administrator` (imię i nazwisko, e-mail, status `Zaproszenie oczekuje` / `Zaproszenie zaakceptowane`), akcjami `Wyślij zaproszenie ponownie` i `Skopiuj link` przy oczekującym zaproszeniu, przełącznikiem `Klub aktywny` (`Aktywny` / `Wyłączony`) i przyciskiem `Oznacz opłaconą` / `Opłacona` (zapisywanym lokalnie w przeglądarce w `localStorage`).
  - **Zakładka `Audyt`:**
    - Dziennik audytu stronicowany kursorem, z filtrami klubu, tabeli, akcji, autora i dat oraz sortowaniem.
    - Rozwinięcie wpisu pokazuje różnice tylko dla zmienionych pól; adres URL zachowuje filtry i stronę.

### Menu górne `/master-admin`
- `Panel`, imię i nazwisko użytkownika, `Wyloguj` (na telefonie także sekcja `Pomoc i uwagi`).

### Pozostałe panele dostępne dla `master_admin`
- W kodzie layoutów `master_admin` ma również dostęp do `/admin` (z linkiem `Master Admin` w `AdminNavbar`) oraz `/koordynator`.

## Jak to zrobić

### Utworzyć nowy klub i zaprosić pierwszego administratora
1. Wejdź w `Panel` (`/master-admin`), zakładka `Kluby`.
2. W sekcji `Nowy klub` wpisz `Nazwa klubu`, `slug-klubu` (małe litery, cyfry i myślniki), `Imię i nazwisko pierwszego admina` oraz `admin@klub.pl`. Sprawdź adres w podglądzie `Zaproszenie trafi na: …`.
3. Kliknij `Utwórz klub i wyślij zaproszenie`. Administrator dostaje e-mail z linkiem i sam ustawia hasło. Operacja jest zapisywana w dzienniku audytu.
4. Jeśli e-mail się nie wyśle, klub i konto zostają. Użyj `Skopiuj link` albo `Wyślij ponownie`.

### Ponowić zaproszenie administratora klubu
1. Na `/master-admin` w sekcji `Kluby` znajdź klub ze statusem `Zaproszenie oczekuje`.
2. Kliknij `Wyślij zaproszenie ponownie` albo `Skopiuj link`. Każda z tych akcji tworzy nowy link, a poprzedni przestaje działać.

### Oznaczyć klub jako wyłączony
1. Na `/master-admin` w sekcji `Kluby` użyj przełącznika `Klub aktywny`. Przełącznik zapisuje tylko status klubu: nie blokuje logowania jego użytkowników.

### Obsłużyć zgłoszenie błędu
1. Na `/master-admin` w sekcji `Zgłoszenia błędów` rozwiń zgłoszenie.
2. Wybierz status (`Nowe`, `W toku`, `Rozwiązane`, `Odrzucone`), wpisz `Notatka administratora` i kliknij `Zapisz`.
3. Jeśli zgłoszenie ma powiązane Issue na GitHubie, kliknij `GitHub #{numer}` (lub `GitHub Issue`).

### Przejrzeć dziennik audytu
1. Na `/master-admin` przełącz zakładkę na `Audyt` (albo kliknij `Pełny dziennik ({liczba})` w sekcji `Ostatni audyt`).
2. Ustaw filtry klubu, tabeli, akcji, autora lub daty; możesz skopiować adres z filtrami i sortowaniem.
3. Użyj `Poprzednia strona` / `Następna strona`, aby przeglądać kolejne porcje wpisów. Rozwiń wpis, aby zobaczyć różnice.

### Skorzystać z asystenta FORMY
- Szybkie komendy bez AI: `Wyświetl treningi`, `Podaj listę zawodników`, `Podaj listę zawodników z treningu`, `Pokaż wyniki ankiet` — dla danych klubu przypisanego do profilu master admina.
- Z Azure OpenAI: wyszukiwanie treningów, zawodników i drużyn, dodawanie zawodników (`create_players`, do 15 naraz) i planowanie treningu (`create_training`). CSV (`generate_csv`, do 15 naraz) asystent tworzy najpierw lokalnym parserem; model jest używany tylko wtedy, gdy parser nie rozpozna zawodnika.

## Uprawnienia

Na podstawie `app/master-admin/layout.tsx`, `app/actions/master-admin.ts`, `app/actions/bug-reports.ts`, `app/actions/session-plans.ts` oraz polityk RLS w `supabase/migrations/`:

- **Zakres platformowy:** dostęp do wszystkich klubów (`clubs`), wszystkich profili (`profiles`), globalnego dziennika audytu (`audit_logs`) i zgłoszeń błędów (`bug_reports`).
- **Tworzenie klubów:** wyłącznie `master_admin` może tworzyć nowe kluby i zapraszać pierwszych administratorów `club_admin` (`createClubWithAdminAction`, `resendClubAdminInviteAction`, `createClubAdminInviteLinkAction`) oraz zmieniać status klubu (`setClubActiveAction`).
- **Obsługa zgłoszeń błędów:** wyłącznie `master_admin` odczytuje i aktualizuje wszystkie zgłoszenia (`getMasterBugReportsAction`, `updateMasterBugReportAction`).
- **Ustawienia szkolenia (`club_training_settings`):** w `/admin/szkolenie` `master_admin` ma **tylko podgląd** — zapis jest wyłącznie dla `club_admin` (polityka RLS `Club admin writes training settings`).
- **Oznaczanie licencji jako opłaconej:** stan przycisku `Opłacona` / `Oznacz opłaconą` jest przechowywany wyłącznie lokalnie w `localStorage` przeglądarki (`forma-master-admin-paid-clubs`), a nie w bazie danych.
- **Asystent FORMY:** działa na danych klubu przypisanego do profilu `master_admin` (`profile.club_id`).

## Pytania / niejasności do potwierdzenia

1. Przełącznik `Klub aktywny` zapisuje `clubs.is_active`, ale logowanie i panele tego nie sprawdzają. Czy wyłączenie klubu ma blokować dostęp jego użytkowników?
2. Oznaczanie licencji jako opłaconej (`forma-master-admin-paid-clubs`) zapisuje się tylko w `localStorage` jednej przeglądarki. Czy docelowo powinno trafić do bazy?
3. W `app/actions/assistant.ts` `getAssistantProfile()` wymaga, aby `master_admin` miał ustawione `profile.club_id`. Konto bez przypisanego klubu dostanie błąd asystenta.
