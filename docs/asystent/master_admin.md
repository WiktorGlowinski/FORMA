# Master Admin (`master_admin`)

## Ekrany

### Panel Master Admin (`/master-admin`)
- **`/master-admin` — Panel** (nagłówek: `Master Admin`, podtytuł `Platforma FORMA`)
  - Zakładki: `Przegląd i kluby` oraz `Audit Logs` (z licznikiem wpisów).
  - **Zakładka `Przegląd i kluby`:**
    - Sekcja `Nowy klub`: pola `Nazwa klubu`, `slug-klubu`, `Imię i nazwisko pierwszego admina`, `admin@klub.pl`, `Hasło startowe`, przycisk `Utwórz klub i konto admina`.
    - Sekcja `Zgłoszenia błędów`: lista zgłoszeń z rozwijanym opisem, wyborem statusu (`Nowe`, `W toku`, `Rozwiązane`, `Odrzucone`), polem `Notatka administratora`, przyciskiem `Zapisz`, linkami `Adres strony` / `Otwórz zrzut ekranu` oraz ewentualnym linkiem `GitHub #{numer}`.
    - Sekcja `Kluby`: lista klubów ze statusem `Aktywny` / `Wyłączony` i przyciskiem `Oznacz opłaconą` / `Opłacona` (zapisywanym lokalnie w przeglądarce w `localStorage`).
    - Sekcja `Ostatni audyt`: 5 najnowszych wpisów i przycisk `Pełny dziennik ({liczba})`.
  - **Zakładka `Audit Logs`:**
    - Dziennik audytu stronicowany kursorem, z filtrami klubu, tabeli, akcji, autora i dat oraz sortowaniem.
    - Rozwinięcie wpisu pokazuje różnice tylko dla zmienionych pól; adres URL zachowuje filtry i stronę.

### Menu górne `/master-admin`
- `Panel`, imię i nazwisko użytkownika, `Wyloguj` (na telefonie także sekcja `Pomoc i uwagi`).

### Pozostałe panele dostępne dla `master_admin`
- W kodzie layoutów `master_admin` ma również dostęp do `/admin` (z linkiem `Master Admin` w `AdminNavbar`) oraz `/koordynator`.

## Jak to zrobić

### Utworzyć nowy klub i konto pierwszego administratora
1. Wejdź w `Panel` (`/master-admin`), zakładka `Przegląd i kluby`.
2. W sekcji `Nowy klub` wpisz `Nazwa klubu`, `slug-klubu` (małe litery, cyfry i myślniki), `Imię i nazwisko pierwszego admina`, `admin@klub.pl` oraz `Hasło startowe` (minimum 6 znaków).
3. Kliknij `Utwórz klub i konto admina`. Operacja jest zapisywana w dzienniku audytu (`club_created`).

### Obsłużyć zgłoszenie błędu
1. Na `/master-admin` w sekcji `Zgłoszenia błędów` rozwiń zgłoszenie.
2. Wybierz status (`Nowe`, `W toku`, `Rozwiązane`, `Odrzucone`), wpisz `Notatka administratora` i kliknij `Zapisz`.
3. Jeśli zgłoszenie ma powiązane Issue na GitHubie, kliknij `GitHub #{numer}` (lub `GitHub Issue`).

### Przejrzeć dziennik audytu
1. Na `/master-admin` przełącz zakładkę na `Audit Logs` (albo kliknij `Pełny dziennik ({liczba})` w sekcji `Ostatni audyt`).
2. Ustaw filtry klubu, tabeli, akcji, autora lub daty; możesz skopiować adres z filtrami i sortowaniem.
3. Użyj `Poprzednia strona` / `Następna strona`, aby przeglądać kolejne porcje wpisów. Rozwiń wpis, aby zobaczyć różnice.

### Skorzystać z asystenta FORMY
- Szybkie komendy bez AI: `Wyświetl treningi`, `Podaj listę zawodników`, `Podaj listę zawodników z treningu`, `Pokaż wyniki ankiet` — dla danych klubu przypisanego do profilu master admina.
- Z Azure OpenAI: wyszukiwanie treningów, zawodników i drużyn, dodawanie zawodników (`create_players`, do 15 naraz) i planowanie treningu (`create_training`). CSV (`generate_csv`, do 15 naraz) asystent tworzy najpierw lokalnym parserem; model jest używany tylko wtedy, gdy parser nie rozpozna zawodnika.

## Uprawnienia

Na podstawie `app/master-admin/layout.tsx`, `app/actions/master-admin.ts`, `app/actions/bug-reports.ts`, `app/actions/session-plans.ts` oraz polityk RLS w `supabase/migrations/`:

- **Zakres platformowy:** dostęp do wszystkich klubów (`clubs`), wszystkich profili (`profiles`), globalnego dziennika audytu (`audit_logs`) i zgłoszeń błędów (`bug_reports`).
- **Tworzenie klubów:** wyłącznie `master_admin` może tworzyć nowe kluby i pierwsze konta `club_admin` (`createClubWithAdminAction`).
- **Obsługa zgłoszeń błędów:** wyłącznie `master_admin` odczytuje i aktualizuje wszystkie zgłoszenia (`getMasterBugReportsAction`, `updateMasterBugReportAction`).
- **Ustawienia szkolenia (`club_training_settings`):** w `/admin/szkolenie` `master_admin` ma **tylko podgląd** — zapis jest wyłącznie dla `club_admin` (polityka RLS `Club admin writes training settings`).
- **Oznaczanie licencji jako opłaconej:** stan przycisku `Opłacona` / `Oznacz opłaconą` jest przechowywany wyłącznie lokalnie w `localStorage` przeglądarki (`forma-master-admin-paid-clubs`), a nie w bazie danych.
- **Asystent FORMY:** działa na danych klubu przypisanego do profilu `master_admin` (`profile.club_id`).

## Pytania / niejasności do potwierdzenia

1. W `createClubWithAdminAction` (`app/actions/master-admin.ts` i `master-admin-panel.tsx`) nadal ustawiane jest `Hasło startowe` dla pierwszego administratora klubu (zamiast zaproszenia e-mail, jak zmieniliśmy dla sztabu w `/admin/sztab`). Czy chcesz w przyszłości zmienić również to?
2. Oznaczanie licencji jako opłaconej (`forma-master-admin-paid-clubs`) zapisuje się tylko w `localStorage` jednej przeglądarki. Czy docelowo powinno trafić do bazy?
3. W `app/actions/assistant.ts` `getAssistantProfile()` wymaga, aby `master_admin` miał ustawione `profile.club_id`. Konto bez przypisanego klubu dostanie błąd asystenta.
