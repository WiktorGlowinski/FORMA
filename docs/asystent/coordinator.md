# Koordynator / Analityk (`coordinator`)

Uwaga: określenia **koordynator** i **analityk** są tożsame i używane zamiennie.

## Ekrany

### Panel koordynatora (`/koordynator`)
- **`/koordynator` — Przegląd klubu** (nagłówek: `Panel koordynatora`, nazwa klubu)
  - Filtry raportu: `Okres od`, `Okres do`, zespół, zawodnik, trener, obecność, powody nieobecności, ocena (`+ / 0 / -`), przyciski `Zastosuj filtry` i `Wyczyść`.
  - Sekcje: `Zgodność ocen trenerów`, `Zespoły i realizacja pracy`, wykres samopoczucia, lista treningów i zawodników z linkami do szczegółów.
- **`/koordynator/biblioteka` — Biblioteka ćwiczeń** (nagłówek: `Biblioteka ćwiczeń`)
  - Zakładki: `Ćwiczenia` i `Szablony` (`/koordynator/biblioteka?tab=szablony`, podgląd zapisanych szablonów konspektów).
  - Filtry ćwiczeń: `Wyszukaj`, `Temat`, `Kategoria wiekowa`, przyciski `Szukaj` i `Wyczyść`.
  - Akcje na ćwiczeniach: `Dodaj ćwiczenie` (formularz z przyciskiem `Zapisz`), na karcie ćwiczenia `Edytuj` oraz `Archiwizuj` (z potwierdzeniem `Potwierdź` / `Anuluj`).
  - Formularz ćwiczenia obsługuje `Grafika ćwiczenia` (`Wybierz grafikę`, `Zmień grafikę`, `Usuń grafikę`) oraz przyciski `Narysuj schemat` i `Edytuj schemat` w edytorze schematu.
  - Edytor schematu ma przyciski `Zapisz schemat` i `Anuluj`.
- **`/koordynator/trening/[trainingId]` — Szczegóły treningu**
  - Podgląd pojedynczej jednostki treningowej, obecności, ocen i ankiet (tylko odczyt).
- **`/trener/[trainingId]/konspekt` — Podgląd konspektu treningu**
  - Tryb `Tylko do odczytu` (bez przycisków `Dodaj z biblioteki`, `Dodaj pusty blok`, `Oznacz jako gotowy`, `Zapisz jako szablon`, `Wczytaj szablon`, `Dodaj własny przybór`, bez zmiany `Grafika ćwiczenia` — widoczny sam podgląd obrazka), z możliwością `Eksportuj PDF`. Widoczne są pola `Asystent`, `Cel gry`, `Zasady gry`, `Działania`, `Nr zajęć`, `Liczba zawodników`, `Przybory` i `Sprzęt (Inne)`.
  - Po zakończonym treningu widoczna jest sekcja `Po treningu` z odpowiedzią trenera (`Tak` / `Częściowo` / `Nie`) oraz polem `Wnioski po treningu` — tylko do odczytu.
- **`/koordynator/trening/[trainingId]/porownanie` — Porównanie ocen**
  - Porównanie oceny trenera prowadzącego i drugiej oceny trenerskiej.
- **`/koordynator/ocena/[evaluationId]` — Szczegóły oceny**
  - Podgląd pojedynczej oceny zawodnika.
- **`/koordynator/zawodnik/[playerId]` — Karta zawodnika**
  - Historia ocen, frekwencji i ankiet zawodnika.
- **`/koordynator/biblioteka` — Biblioteka ćwiczeń**
  - Zakładki `Ćwiczenia` i `Szablony`.
  - Wyszukiwanie ćwiczeń według nazwy, tematu i kategorii wiekowej.
  - Przegląd ćwiczeń klubu oraz zapisanych szablonów konspektów z nazwą, liczbą bloków, celem i sprzętem.

### Menu górne `/koordynator`
- `Przegląd klubu`, `Biblioteka`, `Wyloguj` (na telefonie: `Ustawienia powiadomień` oraz sekcja `Pomoc i uwagi`).
- **`Ustawienia powiadomień`** (okno dialogowe z sekcjami `To urządzenie` i `Co ma przychodzić`):
  - W sekcji `To urządzenie`: stan powiadomień push oraz przycisk `Włącz` lub `Wyłącz na tym urządzeniu` (po włączeniu pojawia się jedno lokalne powiadomienie podglądu).
  - W sekcji `Co ma przychodzić`: przełącznik `Podsumowanie dnia` (19:00–21:30) z podprzełącznikami `Nieocenione treningi`, `Brakujące konspekty` (gdy moduł konspektów jest włączony) i `Nowe sygnały`, oraz `Podsumowanie tygodnia` (poniedziałek 8:00–11:00, domyślnie wyłączone). Jeśli koordynator prowadzi treningi, widzi również przełączniki trenera. Obowiązuje cisza nocna 21:30–7:30 i limit 4 powiadomień dziennie na osobę. Ustawienia dotyczą całego konta.

## Jak to zrobić

### Sprawdzić treningi i oceny w wybranym okresie
1. Wejdź w `Przegląd klubu` (`/koordynator`).
2. Ustaw `Okres od`, `Okres do` oraz ewentualnie zespół, zawodnika, trenera, frekwencję, powód nieobecności lub ocenę.
3. Kliknij `Zastosuj filtry` (aby zresetować, kliknij `Wyczyść`).

### Sprawdzić zgodność ocen trenerów
1. Na `/koordynator` przejdź do sekcji `Zgodność ocen trenerów`.
2. Kliknij wybrany trening, aby otworzyć podgląd `/koordynator/trening/[trainingId]` lub porównanie `/koordynator/trening/[trainingId]/porownanie`.

### Sprawdzić historię zawodnika
1. Na `/koordynator` kliknij nazwisko zawodnika w raporcie.
2. Otworzy się karta `/koordynator/zawodnik/[playerId]`.

### Zarządzać biblioteką ćwiczeń
1. Wejdź w `Biblioteka` (`/koordynator/biblioteka`).
2. Aby znaleźć ćwiczenie, wpisz frazę w `Wyszukaj`, wybierz `Temat` lub `Kategoria wiekowa` i kliknij `Szukaj` (reset: `Wyczyść`).
3. Aby dodać nowe ćwiczenie, kliknij `Dodaj ćwiczenie`, uzupełnij formularz (np. `Tytuł`, `Opis`, `Tematy`, `Kategorie wiekowe`, `Widoczność`: `Dla klubu` lub `Prywatne`) i kliknij `Zapisz`.
   - W polu `Grafika ćwiczenia` możesz kliknąć `Wybierz grafikę` lub `Zmień grafikę`; zapisany schemat dodajesz przez `Narysuj schemat` lub edytujesz przez `Edytuj schemat`, zatwierdzając przyciskiem `Zapisz schemat`.
4. Aby zmienić lub ukryć ćwiczenie, na jego karcie kliknij `Edytuj` albo `Archiwizuj` → `Potwierdź`.
5. Aby przejrzeć zapisane szablony konspektów, przełącz zakładkę na `Szablony`.
6. Zapisane w bloku lub ćwiczeniu schematy z edytora (`Narysuj schemat` / `Edytuj schemat`) przenoszą się razem z grafiką przy `Dodaj z biblioteki`, szablonach i imporcie; koordynator podgląda je w konspekcie w trybie tylko do odczytu oraz na stronie druku.

### Skorzystać z asystenta FORMY
- Szybkie komendy bez AI: `Wyświetl treningi`, `Podaj listę zawodników`, `Podaj listę zawodników z treningu`, `Pokaż wyniki ankiet`.
- Z Azure OpenAI: wyszukiwanie treningów, zawodników i drużyn, dodawanie zawodników (`create_players`, do 15 naraz) i planowanie treningu (`create_training`). CSV (`generate_csv`, do 15 naraz) asystent tworzy najpierw lokalnym parserem; model jest używany tylko wtedy, gdy parser nie rozpozna zawodnika.

## Uprawnienia

Na podstawie `app/koordynator/layout.tsx`, `app/actions/teams.ts`, `app/actions/assistant.ts` oraz polityk RLS w `supabase/migrations/`:

- **Zakres danych:** własny klub (`club_id`). Na ekranie `Przegląd klubu` widok obejmuje przypisane zespoły koordynatora (natomiast asystent ma dostęp do wszystkich aktywnych drużyn swojego klubu).
- **Oceny (`evaluations`) — tylko odczyt:** koordynator **nie może** tworzyć, zmieniać ani usuwać ocen wystawionych przez trenera prowadzącego (wymuszone w RLS `is_coach_of_training`).
- **Drugi trener / porównania:** w RLS ma `SELECT` na przypisanych `evaluation_reviews` i `training_reviewers`.
- **Ankiety (`post_training_surveys`):** `SELECT` dla własnego klubu.
- **Treningi (`trainings`):** według RLS `SELECT`, `INSERT`, `UPDATE` w swoim klubie.
- **Tabele administracyjne (`seasons`, `team_coaches`, `player_team_history`):** koordynator/analityk nie ma uprawnień do ich zmiany (polityki zapisu zostały zawężone do `club_admin` i `master_admin`).
- **Ustawienia szkolenia (`club_training_settings`):** tylko odczyt (nie może ich zmieniać).
- **Dziennik audytu (`audit_logs`):** według RLS `SELECT` dla własnego klubu.
- **Panele `/admin` i `/master-admin`:** brak dostępu (przekierowanie do `/trener`).

## Pytania / niejasności do potwierdzenia

1. W `app/actions/teams.ts` koordynator na `/koordynator` widzi `scopeTeamCount` przypisanych zespołów, podczas gdy w `app/actions/assistant.ts` `getAuthorizedTeamIds` dla roli `coordinator` zwraca wszystkie aktywne drużyny klubu. Który zakres jest docelowy?
2. W `app/actions/assistant.ts` koordynator może uruchomić `create_players` i `generate_csv`, chociaż nie ma dostępu do panelu `/admin/zawodnicy`. Czy to celowe?
3. W `supabase/migrations/20261215000000_baseline.sql` koordynator ma w RLS uprawnienia do zarządzania `seasons`, `team_coaches` i `player_team_history`, mimo że nie ma dostępu do panelu `/admin`. Czy warto to zawęzić w osobnej migracji?
