# Administrator klubu (`club_admin`)

## Ekrany

### Panel administratora (`/admin`)
- **`/admin` — Przegląd** (nagłówek: `Centrum Zarządzania Klubem`, nazwa klubu, bieżący sezon)
  - Szybkie przyciski: `Sztab` → `/admin/sztab`, `Kartoteka` → `/admin/zawodnicy`, `Boiska` → `/admin/boiska`, `Struktura Drużyn` → `/admin/druzyny`.
  - Metryki: `Zawodnicy` (aktywni / wszyscy), `Roczniki` (zespołów), `Sztab` (osób w sztabie), `Sezon` (bieżący sezon).
  - Kafelki modułów: `Drużyny & Roczniki` (`Otwórz zespoły`), `Sztab` (`Zarządzaj sztabem`), `Baza Zawodników` (`Przejdź do bazy`), `Sezony & Herb` (`Zarządzaj cyklem`), `Boiska i obiekty` (`Zarządzaj boiskami`), `Szkolenie` (`Zarządzaj szkoleniem`).
- **`/admin/druzyny` — Drużyny** (`Drużyny & Roczniki`)
  - Lista zespołów w klubie, szczegóły wybranej drużyny, przypisani trenerzy (w tym oznaczenie `I Trener`) i wersja ankiety drużyny (`Automatycznie wg wieku zawodnika`, `Dziecięca (obrazki)`, `Standardowa (skala 1–5)`).
- **`/admin/sztab` — Sztab** (`Sztab`)
  - Lista szkoleniowców z rolami `Trener` i `Analityk` (tożsame z koordynatorem), wyszukiwarka po nazwisku, mailu lub telefonie, status aktywności (`Zablokowany` dla nieaktywnych), przypisane drużyny (dla roli `Analityk`: `Cały klub`).
- **`/admin/zawodnicy` — Gracze** (`Kartoteka Graczy`)
  - Lista/tabela zawodników, wyszukiwarka (nazwisko, imię, numer, e-mail), filtr po drużynie (`Wszystkie drużyny (...)`), sortowanie (`Nazwisko: A–Z`, `Nazwisko: Z–A`, `Numer: rosnąco`, `Numer: malejąco`, `Rocznik: najstarszy`, `Rocznik: najmłodszy`).
  - Dla juniorów (< 18 lat) widoczne są dane opiekuna, dla seniorów (≥ 18 lat) dane zawodnika.
- **`/admin/sezony` — Sezony** (`Sezony & Herb`)
  - Historia sezonów ze statusem `Bieżący` lub `Zarchiwizowany` oraz sekcja herbu klubu (PNG, SVG, JPG lub WEBP do 4.5 MB).
- **`/admin/boiska` — Boiska** (`Boiska i obiekty`)
  - Lista obiektów treningowych dostępnych dla trenerów przy planowaniu zajęć (`Dostępne dla trenerów` / `Nieaktywne`).
- **`/admin/szkolenie` — Szkolenie** (`Szkolenie`)
  - Przełącznik `Konspekty treningów` (`Włączone` / `Wyłączone`) oraz wybór `Profil programu`: `Standard` albo `Program Certyfikacji PZPN dla Szkółek Piłkarskich`.

### Menu górne `/admin`
- `Przegląd`, `Drużyny`, `Sztab`, `Gracze`, `Sezony`, `Boiska`, `Szkolenie`, `Wyloguj` (na telefonie: `Wyloguj z systemu` oraz sekcja `Pomoc i uwagi` z widgetami błędów i sugestii).

## Jak to zrobić

### Utworzyć, edytować lub dezaktywować drużynę
1. Wejdź w `Drużyny` (`/admin/druzyny`).
2. Tworzenie: kliknij `Utwórz drużynę`, wpisz nazwę, kategorię wiekową/rocznik (możesz kliknąć gotową etykietę, np. `U15 (Trampkarz)`), wybierz `Wersja ankiety` i kliknij `Zapisz drużynę`.
3. Edycja: wybierz drużynę z listy, kliknij `Edytuj`, zmień dane (w tym przełącznik `Aktywna drużyna`) i kliknij `Zapisz zmiany`.
4. Dezaktywacja: wybierz aktywną drużynę, kliknij `Usuń` i po odliczaniu 5 sekund potwierdź przyciskiem `Usuń` w oknie `Dezaktywuj drużynę`. Zawodnicy, trenerzy i historia zostają zachowane.

### Przypisać lub odpiąć trenera od drużyny
1. Wejdź w `Drużyny` (`/admin/druzyny`) i wybierz aktywną drużynę.
2. Przypisanie: kliknij `Przypisz trenera`, wybierz osobę z roli `coach`, opcjonalnie zaznacz `Ustaw jako I Trenera` i kliknij `Przypisz do kadry`.
3. Odpięcie: przy trenerze kliknij ikonę kosza (`Odepnij trenera`) i potwierdź przyciskiem `Odepnij` (po 5 sekundach).

### Zaprosić, edytować lub usunąć członka sztabu
1. Wejdź w `Sztab` (`/admin/sztab`).
2. Zapraszanie: kliknij `Dodaj szkoleniowca`, wybierz `Rola w sztabie` (`Trener` lub `Analityk`), wpisz imię i nazwisko, e-mail, opcjonalnie telefon i zdjęcie (`Wgraj zdjęcie`), a następnie kliknij `Wyślij zaproszenie`. Na podany e-mail zostanie wysłany link do ustawienia hasła i aktywacji konta.
3. Edycja: kliknij `Edytuj` przy osobie (lub jej awatar), zmień dane / zdjęcie (`Zmień zdjęcie`) albo odznacz `Konto aktywne (zezwolenie na logowanie)`, a następnie kliknij `Zapisz zmiany`.
4. Usunięcie: kliknij ikonę kosza (`Usuń trenera z bazy`) i po 5 sekundach potwierdź `Tak, usuń`. Konto zostaje trwale usunięte z autoryzacji i odpięte od wszystkich zespołów w klubie.

### Dodać zawodnika ręcznie
1. Wejdź w `Gracze` (`/admin/zawodnicy`) i kliknij `Dodaj gracza`.
2. Uzupełnij `Imię`, `Nazwisko`, `Rocznik`, `Miesiąc`, opcjonalnie `Dzień (opcjonalnie)`, `Nr na koszulce` (1–99), `Drużyna docelowa` i opcjonalnie zdjęcie (`Wgraj zdjęcie`).
3. Dla zawodnika niepełnoletniego (< 18 lat) wymagane są dane opiekuna: `Imię i nazwisko rodzica`, `Telefon do rodzica`, `E-mail rodzica` (dane gracza są opcjonalne).
4. Dla zawodnika pełnoletniego (≥ 18 lat) wymagane są `Telefon zawodnika` i `E-mail zawodnika`.
5. Kliknij `Zapisz gracza`.

### Dodać zawodników z kreatora listy (bez AI)
1. Wejdź w `Gracze` (`/admin/zawodnicy`) i kliknij `Kreator listy`.
2. Wklej listę z Excela, CSV albo luźne linie (z rocznikiem, wiekiem np. `10 lat`, numerem `#10` / `nr 7`, telefonem, e-mailem i opiekunem po słowach `rodzic`/`opiekun`/`mama`/`tata`).
3. W razie potrzeby zmień kolejność imię/nazwisko (`Automatycznie`, `Imię Nazwisko`, `Nazwisko Imię`) oraz przypisanie kolumn dla wklejki tabelarycznej.
4. Pola oznaczone na żółto (`guess`) i na czerwono (błędy walidacji) popraw ręcznie bezpośrednio w tabeli. Możesz opcjonalnie użyć `Popraw niepewne wiersze z AI`.
5. Kliknij `Pobierz CSV` albo `Dodaj do drużyny` i potwierdź przyciskiem `Potwierdź zapis`.

### Zaimportować zawodników z pliku CSV
1. Wejdź w `Gracze` (`/admin/zawodnicy`) i kliknij `Importuj z CSV`.
2. W razie potrzeby kliknij `Pobierz wzorcowy plik CSV (.csv)` lub rozwiń `Jak przygotować plik?`.
3. Format: UTF-8, separator średnik (`;`) lub przecinek (`,`), kolumny `imie;nazwisko;rocznik;numer;telefon_gracza;email_gracza;imie_rodzica;telefon_rodzica;email_rodzica`.
4. Wybierz wymaganą `Drużyna docelowa dla importu:`.
5. Kliknij `Wybierz plik CSV z komputera`, sprawdź podgląd i walidację wierszy.
6. Kliknij `Zapisz {liczba} graczy` (lub `Importuj {liczba} poprawnych`, gdy część wierszy ma błędy — pojawi się okno potwierdzenia).

### Edytować, przenieść lub dezaktywować zawodnika oraz zmienić jego zdjęcie
1. Wejdź w `Gracze` (`/admin/zawodnicy`).
2. Edycja: kliknij `Edytuj`, zmień dane (lub `Zawodnik aktywny`) i kliknij `Zapisz zmiany`.
3. Transfer: kliknij `Zmień drużynę`, wybierz `Drużyna docelowa` i kliknij `Potwierdź transfer`.
4. Dezaktywacja: kliknij ikonę kosza (`Usuń zawodnika`) i po 5 sekundach potwierdź `Usuń`. Zawodnik zostaje oznaczony jako nieaktywny i odpięty od drużyny; historia zostaje zachowana.
5. Zdjęcie: kliknij awatar lub imię i nazwisko zawodnika, następnie `Wgraj zdjęcie` / `Zmień zdjęcie` albo `Usuń bieżące zdjęcie`.

### Dodać nowy sezon lub zmienić herb klubu
1. Wejdź w `Sezony` (`/admin/sezony`).
2. Nowy sezon: kliknij `Nowy sezon`, wpisz `Nazwa cyklu`, `Data startu`, `Data końca` i kliknij `Otwórz cykl`. Nowy sezon automatycznie staje się bieżący, a poprzedni zostaje zarchiwizowany.
3. Przełączenie sezonu: przy zarchiwizowanym sezonie kliknij `Ustaw jako bieżący`.
4. Herb klubu: kliknij `Wgraj herb z dysku` / `Zmień plik herbu` (lub ikonę kosza, by usunąć).

### Dodać, edytować lub dezaktywować boisko
1. Wejdź w `Boiska` (`/admin/boiska`).
2. Dodawanie: wpisz nazwę w polu `np. Boisko główne` i kliknij `Dodaj boisko`.
3. Edycja: kliknij ikonę ołówka (`Edytuj boisko`), zmień nazwę lub `Aktywne boisko` i kliknij `Zapisz`.
4. Dezaktywacja: kliknij ikonę kosza (`Dezaktywuj boisko`) i po 5 sekundach potwierdź `Usuń`. Historia treningów zostaje zachowana.

### Skonfigurować konspekty treningów i profil programu
1. Wejdź w `Szkolenie` (`/admin/szkolenie`).
2. Przełącz `Konspekty treningów` (`Włączone` / `Wyłączone`).
3. Wybierz `Profil programu`: `Standard` lub `Program Certyfikacji PZPN dla Szkółek Piłkarskich`.
4. Kliknij `Zapisz ustawienia`. Po wyłączeniu konspekty znikają z ekranów trenera, ale zapisane plany zostają w systemie.

### Przez asystenta FORMY (dane własnego klubu)
- Szybkie komendy bez AI: `Wyświetl treningi`, `Podaj listę zawodników`, `Podaj listę zawodników z treningu` (z opcjonalną datą i drużyną), `Pokaż wyniki ankiet`.
- Z Azure OpenAI: wyszukiwanie treningów, zawodników i drużyn, dodawanie do 15 zawodników naraz (`create_players`) i planowanie treningu (`create_training`). CSV (`generate_csv`, do 15 zawodników naraz) asystent tworzy najpierw lokalnym parserem; model jest używany tylko wtedy, gdy parser nie rozpozna zawodnika. Zapis wymaga potwierdzenia.

## Uprawnienia

Na podstawie `app/actions/admin.ts`, `app/actions/session-plans.ts`, `app/actions/assistant.ts` oraz polityk RLS w `supabase/migrations/`:

- **Zakres danych:** wyłącznie własny klub (`club_id`). Brak dostępu do danych innych klubów i brak dostępu do panelu `/master-admin`.
- **Drużyny (`teams`), przypisania (`team_coaches`), historia przynależności (`player_team_history`), sezony (`seasons`):** pełne zarządzanie w swoim klubie.
- **Boiska (`club_fields`):** dodawanie, edycja, dezaktywacja i odczyt w swoim klubie.
- **Ustawienia szkolenia (`club_training_settings`):** wyłącznie `club_admin` może je zapisywać (`Club admin writes training settings`).
- **Herb / dane klubu (`clubs`):** odczyt własnego klubu i aktualizacja logo własnego klubu (`Admin klubu aktualizuje logo swojego klubu`).
- **Oceny (`evaluations`) i ankiety (`post_training_surveys`):** wyłącznie odczyt (`SELECT`) w swoim klubie. Zapis/edycja/usuwanie ocen i ankiet zostało zawężone do trenera prowadzącego (`is_coach_of_training`) i `master_admin`.
- **Dziennik audytu (`audit_logs`):** według RLS `club_admin` ma `SELECT` dla wpisów swojego klubu (w samym panelu `/admin` nie ma ekranu dziennika audytu).
- **Asystent FORMY:** widzi wszystkie aktywne drużyny, zawodników, treningi i ankiety swojego klubu; może dodawać zawodników (do 15 naraz), generować CSV (do 15 naraz, najpierw lokalnym parserem) i planować treningi (zawsze po potwierdzeniu podglądu).
- **Panel koordynatora (`/koordynator`):** nie jest częścią nawigacji administratora klubu (w kontekście roli `club_admin` nie wskazuj `/koordynator` jako docelowego ekranu admina).

## Niejasności do weryfikacji w przyszłości

- W `app/koordynator/layout.tsx` (oraz w teście `e2e/staff/admin.spec.ts`) techniczny dostęp dla `club_admin` jest nadal otwarty; decyzja produktowa brzmi, że admin nie powinien z niego korzystać.
- W politykach RLS `club_admin` ma pełny zapis na `evaluations` i `post_training_surveys`, mimo że w panelu `/admin` nie ma ekranów oceniania.
