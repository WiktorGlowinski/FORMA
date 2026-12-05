# ADR 0009: Ankieta Samopoczucia Zawodników z Wersjami Wiekowymi

- **Status:** Zaakceptowany
- **Data:** 2026-12
- **Obszar:** Domena Sportowa / Dobrostan Zawodników / UX Ankiet

---

## 1. Kontekst i Problem

Dotychczasowa ankieta potreningowa (`post_training_surveys`) zbierała wyłącznie dwa wskaźniki liczbowe w skali 1–5 (`fatigue` jako RPE oraz `satisfaction`) oraz opcjonalną notatkę. Takie podejście ma dwa główne ograniczenia:

1. **Niedopasowanie rozwojowe do najmłodszych zawodników**: badania nad dziecięcą skalą OMNI-RPE wskazują, że trafność samooceny obciążenia rośnie z wiekiem — u dzieci w wieku 6–9 lat jest umiarkowana, a 5-stopniowa skala liczbowa bywa zbyt abstrakcyjna.
2. **Brak wglądu w wymiar emocjonalny i społeczny**: samo zmęczenie fizyczne i ogólne zadowolenie nie pokazują, jak zawodnik czuł się psychicznie na treningu, czy czerpał z niego radość oraz czy czuł przynależność do drużyny.

Jednocześnie ankieta musi pozostać wolna od pytań medycznych/zdrowotnych (poza zakresem danych wrażliwych) i nadal działać jednorazowo z 24-godzinnym czasem wygaśnięcia.

---

## 2. Podjęta Decyzja

1. **Trzy warianty ankiety (`survey_variant`: `kids_3`, `kids_5`, `standard`)**:
   - `kids_3` (wiek ≤ 9 lat w dniu treningu): 4 pytania (zmęczenie, nastrój, radość, przynależność do drużyny) z 3 dużymi przyciskami obrazkowymi mapowanymi na wartości `1`, `3`, `5`. Pytanie o ogólne zadowolenie (`satisfaction`) jest ukryte i zapisywane jako `null`.
   - `kids_5` (wiek 10–12 lat w dniu treningu): 5 pytań w pełnej skali 1–5 z czytelnymi ikonami/buźkami i podpisami tekstowymi.
   - `standard` (wiek ≥ 13 lat): 5 pytań w klasycznej skali liczbowej 1–5 z etykietami krańców skali.
2. **Wspólna skala 1–5 w bazie danych**:
   - Wszystkie odpowiedzi (`fatigue`, `mood`, `enjoyment`, `belonging`, `satisfaction`) są przechowywane w tej samej skali `1–5` (`smallint CHECK (... BETWEEN 1 AND 5)`).
   - Mapowanie `kids_3` na `{1, 3, 5}` pozwala porównywać trendy w czasie bez konwersji i zachowuje spójność schematu.
   - Walidacja wartości odbywa się po stronie serwera na podstawie `survey_variant` zapisanego w rekordzie ankiety.
3. **Automatyczny dobór po wieku zawodnika i nadpisanie w drużynie (`teams.survey_variant_mode`)**:
   - W trybie `auto` (domyślnym) wariant jest wyliczany na dzień treningu dla konkretnego zawodnika (z `birth_date`, a w razie braku z `birth_year`), dzięki czemu również goście z młodszego rocznika dostają odpowiednią wersję.
   - Administrator klubu może ustawić dla drużyny tryb `kids` (wymusza wariant dziecięcy) lub `standard` (wymusza skalę 1–5 niezależnie od wieku).
   - Odbiorca (`recipient`: `player` lub `parent`) jest pobierany z `players.preferred_survey_recipient`; wariant `parent` wyświetla przypomnienie o wspólnym wypełnieniu z dzieckiem.
4. **Wyłączenie `kids_3` z ACWR i alertów przeciążeniowych**:
   - Ze względu na niższą precyzję deklaracji wysiłku u najmłodszych dzieci, ankiety `kids_3` są pomijane przy wyliczaniu ACWR, `recentRpe` oraz alertu `high_fatigue`.
   - Dodano alert `low_mood` („Słaby nastrój”), gdy zawodnik zgłosi `mood ≤ 2` w co najmniej 2 z 3 ostatnich wypełnionych ankiet.
5. **Zakres pytań**: świadomie pominięto pytania o ból lub stan zdrowia (obszar ten pozostaje poza ankietą samopoczucia).

---

## 3. Konsekwencje

### Zalety (Pozytywne)
- **Wyższa trafność i dostępność dla dzieci**: młodsze roczniki otrzymują prostsze, czytelniejsze wybory bez utraty spójności danych w bazie.
- **Wczesne wychwytywanie spadków samopoczucia**: trener widzi trend nastroju i radości na karcie zawodnika oraz otrzymuje sygnał `low_mood` bez tworzenia rankingów między zawodnikami.
- **Brak wpływu na historyczne dane**: istniejące rekordy ankiet zachowują wariant `standard` i puste nowe kolumny.

### Ograniczenia i Środki Zaradcze
- **Brak bezpośredniej porównywalności RPE między `kids_3` a starszymi grupami**: wykluczenie `kids_3` z ACWR i `high_fatigue` zapobiega fałszywym alarmom przeciążeniowym.
- **Konieczność pilnowania spójności w jednym miejscu**: funkcja `resolveSurveyVariant` oraz `buildSurveyRows` stanowią jedyne źródło prawdy przy tworzeniu ankiet.
