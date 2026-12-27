# Trener (`coach`)

## Ekrany

### Panel trenera (`/trener`)
- **`/trener` — Jednostki** (`TrainingBoard`)
  - Tablica treningów przypisanych drużyn oraz treningów prowadzonych przez trenera.
  - Statusy treningów: `Zaplanowany`, `Zrealizowany`, `Odwołany`.
  - Przyciski na widoku: `Zaplanuj trening`, `Oceń skład`, `Edytuj trening`, `Odwołaj` / `Odwołaj trening`, `Druga ocena ✓` / `Oceń jako drugi trener`, link do porównania ocen (`Porównanie ocen jest gotowe`) oraz status konspektu (gdy moduł jest włączony).
- **`/trener/konspekty` — Konspekty** (`CoachSessionPlansList`)
  - Lista wszystkich zapisanych konspektów z odpowiadającymi im treningami (widoczna, gdy moduł konspektów jest włączony w `Szkolenie`).
  - Filtry: wyszukiwarka (`Szukaj konspektu lub treningu`), `Status konspektu` (`Wszystkie`, `Gotowe`, `Szkice`), `Drużyna`, `Status treningu` (`Wszystkie treningi`, `Zaplanowane`, `Zrealizowane`, `Odwołane`) oraz `Sortowanie` (`Data treningu (najnowsze)`, `Data treningu (najstarsze)`, `Ostatnio edytowane`, `Drużyna (A–Z)`, `Status konspektu`).
  - Przyciski na karcie konspektu: `Otwórz konspekt`, `Drukuj`, `Trening` oraz znacznik statusu konspektu.
- **`/trener/zawodnicy` — Kadra**
  - Lista zawodników z drużyn przypisanych do trenera z przejściem do kartoteki zawodnika.
- **`/trener/zawodnicy/[id]` — Karta zawodnika**
  - Szczegóły zawodnika, historia ocen i samopoczucia.
- **`/trener/analiza` — Analiza**
  - Nagłówek `Analiza na dziś`, sekcje: `Sygnalizator szatniowy`, `Samopoczucie zespołu`, `Plan vs Realia`.
- **`/trener/[trainingId]` — Ocena treningu** (`QuickEvaluation`)
  - Ocenianie składu w skali `-`, `0`, `+` lub oznaczanie nieobecności (`Nieobecność / Kontuzja (↓)`).
  - Przycisk `+ Gość` do dodawania zawodnika gościnnego z klubu na dany trening.
  - Sekcja ankiet: `Ankieta potreningowa RPE` (`Wyślij` / `Kopiuj` / `Skopiowano`), tryb `Ankieta na miejscu` (`Zapisz i następny` / `Zapisz odpowiedź`) oraz `Podsumowanie ankiet RPE`.
- **`/trener/[trainingId]/druga-ocena` — Druga ocena**
  - Osobna ocena treningu jako drugi trener (`evaluation_reviews`).
- **`/trener/[trainingId]/porownanie` — Porównanie ocen**
  - Porównanie oceny trenera prowadzącego z drugą oceną trenerską.
- **`/trener/[trainingId]/konspekt` — Konspekt treningu**
  - Edytor planu jednostki treningowej (widoczny, gdy administrator włączy moduł w `Szkolenie`).
  - Nagłówek z danymi treningu i polem tylko do odczytu `Asystent`.
  - Pola szczegółowe: w profilu `PZPN` sekcja `Model gry` (`Cel gry`, `Zasady gry`, `Działania`, `Nr zajęć`, `Liczba zawodników`), w profilu `Standard` te same pola w zwijanej sekcji `Więcej szczegółów`.
  - Lista `Przybory` z polem liczby, przyciskiem `Dodaj własny przybór` oraz wolnym polem `Sprzęt (Inne)`.
  - W każdej części (`Część wstępna`, `Część główna`, `Część końcowa`): przyciski `Dodaj z biblioteki` (`Wybierz`) i `Dodaj pusty blok`.
  - W rozwinięciu bloku (`Opis, organizacja i wskazówki`): pole `Grafika ćwiczenia` (`Wybierz grafikę` / `Zmień grafikę` / `Usuń grafikę`). Grafika jest automatycznie zmniejszana do WebP (maks. 1600 px, 2 MB), przenoszona przy `Dodaj z biblioteki` i `Zapisz jako szablon` oraz widoczna w druku.
  - Na dole: `Oznacz jako gotowy`, `Eksportuj PDF` (zapisuje oczekujące zmiany przed otwarciem druku), `Zapisz jako szablon` (`Zapisz szablon`), `Wczytaj szablon` (`Wybierz`, a przy istniejącej treści potwierdzenie `Potwierdź` / `Anuluj`) oraz `Importuj konspekt` (źródła: `Wklej tekst`, `Plik Word lub PDF` — `.docx` i `.pdf` do 15 MB, przetwarzane w przeglądarce; komunikat dla starego `.doc`; przy skanie PDF bez warstwy tekstu renderowanie do 4 stron jako obrazy z propozycją `Uporządkuj z AI`; oraz `Zdjęcie lub skan` — aparat lub pliki obrazów, maks. 4 strony zmniejszane do 1600 px; edytowalny podgląd z przyciskiem `Uporządkuj z AI` wymagającym zgody na Gemini, sekcją `Nieprzypisany tekst` / `Dodaj do notatek`, sekcją `Grafiki bez przypisania`, opcją `Zapisz ćwiczenia także do biblioteki klubu`, zapis `Zapisz jako szkic`). Wynik `Uporządkuj z AI` zastępuje szkic dopiero po potwierdzeniu (`Zastąp szkic wynikiem AI`), a grafiki ze zdjęć i skanów trener dodaje ręcznie w podglądzie.
  - Po zakończonym treningu pod edytorem: sekcja `Po treningu` z odpowiedzią na cel (`Tak`, `Częściowo`, `Nie`) i polem `Wnioski po treningu`.
- **`/trener/[trainingId]/konspekt/druk` — Druk / PDF konspektu**
  - Widok wydruku/PDF konspektu (układ standardowy lub PZPN).

### Menu górne `/trener`
- `Jednostki`, `Konspekty` (gdy klub ma włączone konspekty treningów), `Kadra`, `Analiza`, `Wyloguj` (na telefonie: `Ustawienia powiadomień` oraz sekcja `Pomoc i uwagi`).
- **`Ustawienia powiadomień`** (okno dialogowe z sekcjami `To urządzenie` i `Co ma przychodzić`):
  - W sekcji `To urządzenie`: stan powiadomień push oraz przycisk `Włącz` lub `Wyłącz na tym urządzeniu` (po włączeniu pojawia się jedno lokalne powiadomienie podglądu).
  - W sekcji `Co ma przychodzić`: przełączniki `Nadchodzący trening` (1–2 godz. przed startem), `Ocena po treningu` (30 min–6 godz. po zakończeniu), `Zaległa ocena z wczoraj` (dzień po, 9:00–12:00), `Konspekt na jutro` (dzień przed, 18:00–21:30, tylko gdy klub ma włączone konspekty treningów), `Niewysłane ankiety` (1–4 godz. po ocenie), `Niska frekwencja ankiet` (dzień po, 9:00–12:00) oraz `Sygnały zawodników`. Obowiązuje cisza nocna 21:30–7:30 i limit 4 powiadomień dziennie na osobę. Ustawienia dotyczą całego konta.

## Jak to zrobić

### Zaplanować nowy trening
1. Wejdź w `Jednostki` (`/trener`).
2. Kliknij `Zaplanuj trening`, wybierz drużynę, boisko, datę i godziny (dostępne są szybkie sloty oraz czasy trwania 45–120 min), opcjonalnie typ (`Taktyczny`, `Motoryczny`, `Techniczny`, `Mecz kontrolny`, `Regeneracyjny`), temat i cel.
3. Kliknij `Utwórz jednostkę`.

### Edytować lub odwołać trening
1. Na karcie treningu w `/trener` kliknij `Edytuj trening` (ikona ołówka), zmień dane i zapisz.
2. Aby odwołać, kliknij `Odwołaj` i wybierz lub wpisz powód (np. `Niekorzystne warunki atmosferyczne`, `Niedostępność boiska / hali`).

### Ocenić zawodników po treningu i dodać gościa
1. Na karcie treningu w `/trener` kliknij `Oceń skład` (lub otwórz `/trener/[trainingId]`).
2. Dla każdego zawodnika wybierz `-`, `0`, `+` albo `Nieobecność / Kontuzja (↓)` i powód nieobecności. Opcjonalnie dopisz notatkę.
3. Aby dodać zawodnika spoza stałego składu na ten trening, kliknij `+ Gość` i wyszukaj zawodnika z klubu.

### Wysłać ankietę potreningową lub uruchomić ją na miejscu
1. W widoku oceny treningu (`/trener/[trainingId]`) przejdź do sekcji `Ankieta potreningowa RPE`.
2. Kliknij `Wyślij` lub `Kopiuj` przy linku zawodnika/rodzica, aby udostępnić jednorazowy link.
3. Albo kliknij `Ankieta na miejscu`, wybierz zawodnika i zapisuj odpowiedzi przyciskami `Zapisz i następny` / `Zapisz odpowiedź`.

### Wystawić drugą ocenę i zobaczyć porównanie
1. Na karcie treningu kliknij `Oceń jako drugi trener` (lub otwórz `/trener/[trainingId]/druga-ocena`).
2. Po zakończeniu drugiej oceny na karcie pojawi się `Druga ocena ✓` i link `Porównanie ocen jest gotowe` (`/trener/[trainingId]/porownanie`).

### Skorzystać z konspektu treningu
1. Jeśli administrator włączył moduł `Konspekty treningów`, otwórz konspekt przy treningu (`/trener/[trainingId]/konspekt`).
2. Dodaj ćwiczenia przyciskiem `Dodaj z biblioteki` (okno z wyszukiwarką i przyciskiem `Wybierz`) albo `Dodaj pusty blok`.
3. Aby dodać schemat ćwiczenia na boisku, rozwiń `Opis, organizacja i wskazówki` w bloku i kliknij `Narysuj schemat` (lub `Edytuj schemat` dla istniejącego schematu, albo `Narysuj nowy schemat` gdy blok ma grafikę wgraną ręcznie). W pełnoekranowym edytorze wybierz tło boiska (`Tło boiska`), dodawaj elementy z paska narzędzi (np. `Zawodnik`, `Stożek`, `Strzałka`), używaj `Cofnij`/`Ponów` i `Siatka`, a strzałki kończ podwójnym kliknięciem lub przyciskiem `Gotowe`. Na telefonie obróć ekran do poziomu (`Obróć telefon`). Kliknij `Zapisz schemat` — schemat zapisze się jako grafika bloku oraz edytowalna scena.
4. Przy imporcie konspektu w podglądzie bloku bez grafiki dostępny jest przycisk `Narysuj schemat`.
5. Aby zapisać układ na przyszłość, kliknij `Zapisz jako szablon`, wpisz nazwę i kliknij `Zapisz szablon`. Aby wczytać gotowy układ, kliknij `Wczytaj szablon` i `Wybierz` (gdy konspekt ma już treść, potwierdź przyciskiem `Potwierdź`).
6. Gdy spełnione są wymagania profilu `Standard` lub `PZPN`, kliknij `Oznacz jako gotowy`.
7. Kliknij `Eksportuj PDF` — edytor najpierw zapisuje bieżące zmiany, a potem otwiera widok druku (`/trener/[trainingId]/konspekt/druk`).

### Ocenić realizację celu konspektu po treningu
1. Po ocenieniu wszystkich zawodników na ekranie `Wszyscy zawodnicy ocenieni.` (jeśli trening ma konspekt) pojawi się karta `Cel konspektu osiągnięty?`.
2. Wybierz `Tak`, `Częściowo` albo `Nie`, opcjonalnie uzupełnij pole `Wnioski po treningu` i kliknij `Zapisz odpowiedź` (później możesz użyć `Zmień`).
3. Po zakończonym treningu ta sama odpowiedź i wnioski są widoczne i edytowalne w sekcji `Po treningu` na stronie konspektu (`/trener/[trainingId]/konspekt`).

### Skorzystać z asystenta FORMY
- Szybkie komendy bez Gemini: `Wyświetl treningi`, `Podaj listę zawodników`, `Podaj listę zawodników z treningu`, `Pokaż wyniki ankiet` — wyłącznie dla Twoich drużyn i treningów.
- Z Gemini (po zatwierdzeniu podglądu): wyszukiwanie treningów, zawodników i drużyn oraz planowanie treningu (`create_training`).
- Dodawanie stałych zawodników do bazy (`create_players`) i generowanie list CSV (`generate_csv`) nie są dostępne dla trenera — wykonuje je administrator klubu.

## Uprawnienia

Na podstawie `app/trener/layout.tsx`, `app/actions/coach.ts`, `app/actions/reviews.ts`, `app/actions/assistant.ts` oraz polityk RLS w `supabase/migrations/`:

- **Zakres danych:** wyłącznie przypisane drużyny (`team_coaches` z `revoked_at IS NULL`) oraz treningi, które trener prowadzi (`lead_coach_id`).
- **Oceny (`evaluations`):** tworzenie, edycja i usuwanie ocen na treningach swoich drużyn (`is_coach_of_training`).
- **Druga ocena (`evaluation_reviews`):** osobna tabela dla drugiego trenera; nie nadpisuje oceny trenera prowadzącego.
- **Ankiety (`post_training_surveys`):** odczyt i zarządzanie ankietami na treningach swoich drużyn.
- **Stała kartoteka zawodników (`players`), drużyny, sztab, boiska, sezony:** trener nie zarządza nimi (brak dostępu do `/admin`). W widoku treningu może jedynie dodać zawodnika gościnnego (`+ Gość`).
- **Ustawienia szkolenia (`club_training_settings`):** tylko odczyt.
- **Konspekty treningów:** tworzenie i edycja konspektów swoich treningów (gdy moduł jest włączony przez administratora).
- **Panele `/koordynator`, `/admin`, `/master-admin`:** brak dostępu.

## Pytania / niejasności do potwierdzenia

1. W `app/trener/layout.tsx` `getActiveStaff()` przepuszcza każdą rolę sztabową (nie tylko `coach`). Czy `coach_admin`/`coordinator`/`master_admin` mają faktycznie wchodzić do `/trener`, czy tylko `coach`?
2. Nazwy przycisków wewnątrz `quick-evaluation.tsx` dla zamykania treningu oraz dokładne etykiety powodów nieobecności warto jeszcze raz zweryfikować, jeśli będą się zmieniać.
