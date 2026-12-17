# Mateusz: zadania

**Twoja rola:** odpowiadasz za **panel koordynatora** w nowym module. Koordynator to osoba, która w klubie pilnuje jakości szkolenia. Nie prowadzi treningów sam, ale przygotowuje trenerom materiały, planuje, co drużyny ćwiczą w kolejnych tygodniach, i sprawdza, czy dokumentacja jest kompletna.

Robisz dla niego cztery rzeczy:

1. **Bibliotekę ćwiczeń i szablony**, z których trenerzy składają konspekty.
2. **Panel „Gotowość dokumentacji”**: które treningi nie mają jeszcze gotowego konspektu.
3. **Plan cyklu**: temat na każdy tydzień dla drużyny, na przykład „prowadzenie piłki”.
4. **Plan kontra rzeczywistość**: czy cele z konspektów się udawały i czy obciążenie było takie, jak planowano.

**Ważne:** koordynator **nie zmienia** konspektu konkretnego treningu ani ocen zawodników. Tylko je ogląda. To zasada FORMY, której pilnuje też baza.

## Twoje pliki

- `app/koordynator/**`, w tym nowe strony `biblioteka/` i `plan/`
- `components/coordinator/**`
- `components/session-plans/library/*`: komponent biblioteki, który Wiktor osadzi też w edytorze trenera

**Nie robisz migracji ani akcji serwerowych.** Akcje biblioteki, szablonów i planu cyklu Wiktor robi w pierwszym PR-ze, a Ty budujesz na nich ekrany. Brakuje czegoś w bazie albo w akcji? Napisz do Wiktora, co i po co, a w międzyczasie rób resztę.

## Zanim zaczniesz (do 21 grudnia)

Baza będzie gotowa około **21 grudnia**. Do tego czasu:

- [ ] Przeczytaj `AGENTS.md`, `docs/zespol/README.md` i w specyfikacji sekcje 5.4 i 5.6.
- [ ] Przejrzyj obecny panel koordynatora (`app/koordynator/page.tsx` i `components/coordinator/`). Nowe rzeczy mają wyglądać tak samo.
- [ ] Rozrysuj na kartce albo w Figmie ekran biblioteki i panel gotowości na telefonie. 15 minut, ale potem budowanie idzie szybciej.

## Tydzień 1–2 (21 grudnia – 3 stycznia): biblioteka ćwiczeń

**Co widzi koordynator:** nowa zakładka „Biblioteka” w jego panelu. Lista ćwiczeń klubu z wyszukiwarką, filtrami po temacie i kategorii wiekowej, przyciski „Dodaj ćwiczenie”, „Edytuj” i „Archiwizuj”. Druga zakładka „Szablony” to lista zapisanych konspektów do ponownego użycia.

- [ ] Strona `/koordynator/biblioteka` z listą i wyszukiwarką.
- [ ] Formularz ćwiczenia: tytuł, opis, organizacja, wskazówki, sprzęt, domyślny czas, kategorie wiekowe, tematy, widoczność (dla klubu albo prywatne).
- [ ] Archiwizacja zamiast usuwania. Ćwiczenie znika z listy, ale konspekty, które go używały, zostają nietknięte.
- [ ] Zakładka „Szablony”: lista, podgląd, zmiana nazwy, archiwizacja.
- [ ] **Komponent wyboru ćwiczenia** (`components/session-plans/library/exercise-picker.tsx`): wyszukiwarka i lista z przyciskiem „Wybierz”. Wiktor osadzi go w edytorze trenera, więc uzgodnij z nim, co komponent przyjmuje i co zwraca.
- [ ] Test E2E: koordynator dodaje ćwiczenie, znajduje je wyszukiwarką i archiwizuje.

**Gotowe, gdy:** na telefonie (360 px) da się dodać i znaleźć ćwiczenie, a trener innego klubu go nie widzi (sprawdzą to testy Wiktora).

## Tydzień 3 (4–10 stycznia): gotowość dokumentacji i plan cyklu

### Panel „Gotowość dokumentacji”

Widoczny tylko w klubach z profilem PZPN. Kluby w Programie Certyfikacji muszą wgrywać konspekty do systemu PZPN, a ten panel ostrzega koordynatora wcześniej, zanim PZPN pokaże czerwoną kropkę.

- [ ] Karta w panelu koordynatora: „X treningów z ostatnich 14 dni bez gotowego konspektu”.
- [ ] Lista: data, drużyna, trener, status (brak albo szkic), link do konspektu.
- [ ] Gdy wszystko jest gotowe: „Dokumentacja kompletna”.
- [ ] W klubie z profilem Standard panelu w ogóle nie ma, nawet pustego.

### Plan cyklu

- [ ] Strona `/koordynator/plan`: wybór drużyny, lista cykli, nowy cykl (nazwa, daty od–do, cele).
- [ ] W cyklu lista tygodni z polem „Temat tygodnia”.
- [ ] Temat tygodnia pojawia się trenerowi w nagłówku konspektu. Dane daje akcja Wiktora, Ty dbasz o zapis tematu.

**Punkt kontrolny 10 stycznia:** biblioteka i panel gotowości scalone w `main`.

## Tydzień 4 (11–15 stycznia): plan kontra rzeczywistość

**Co widzi koordynator:** w analityce drużyny nowa sekcja dla wybranego cyklu:

- temat cyklu i tygodni,
- ile celów z konspektów osiągnięto: tak / częściowo / nie,
- planowane obciążenie (RPE z treningu) obok średniego RPE z ankiet zawodników,
- ile treningów w cyklu miało konspekt.

- [ ] Uzgodnij z Wiktorem na początku tygodnia kształt danych z jego akcji.
- [ ] Wykresy w stylu istniejącej analityki (`components/coach/team-analytics.tsx`). Kolory tylko z tokenów FORMY, bez nowych palet.
- [ ] Stan pusty: „W tym cyklu nie ma jeszcze konspektów” zamiast pustego wykresu.
- [ ] Podgląd konspektu w widoku treningu u koordynatora (tylko odczyt, z przyciskiem PDF od Jana).

## Jak pracować z asystentem

Na początek każdej rozmowy:

> Przeczytaj `AGENTS.md`, `docs/zespol/ZADANIA_Mateusz.md` i `docs/SPEC_konspekty_etap1.md`. Pracuję tylko w plikach wymienionych w moim pliku z zadaniami. Nie twórz migracji: jeśli czegoś brakuje w bazie, wypisz to i zatrzymaj się. Dziś robimy: <zadanie z listy>. Najpierw pokaż plan i listę plików.

Przed PR-em: `npm run lint`, `npx tsc --noEmit`, `npm run test:e2e`. PR-y oznaczaj do recenzji Wiktora.
