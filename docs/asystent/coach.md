# Trener (`coach`)

## Ekrany

### Panel trenera (`/trener`)
- **`/trener` — Jednostki** (`TrainingBoard`)
  - Tablica treningów przypisanych drużyn oraz treningów prowadzonych przez trenera.
  - Statusy treningów: `Zaplanowany`, `Zrealizowany`, `Odwołany`.
  - Przyciski na widoku: `Zaplanuj trening`, `Oceń skład`, `Edytuj trening`, `Odwołaj` / `Odwołaj trening`, `Druga ocena ✓` / `Oceń jako drugi trener`, link do porównania ocen (`Porównanie ocen jest gotowe`) oraz status konspektu (gdy moduł jest włączony).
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
- **`/trener/[trainingId]/konspekt/druk` — Druk / PDF konspektu**
  - Widok wydruku/PDF konspektu (układ standardowy lub PZPN).

### Menu górne `/trener`
- `Jednostki`, `Kadra`, `Analiza`, `Wyloguj` (na telefonie: przełącznik powiadomień push oraz sekcja `Pomoc i uwagi`).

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
2. Uzupełnij plan zajęć i (gdy spełnione są wymagania profilu `Standard` lub `PZPN`) oznacz go jako gotowy.
3. Widok druku/PDF jest dostępny pod `/trener/[trainingId]/konspekt/druk`.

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
