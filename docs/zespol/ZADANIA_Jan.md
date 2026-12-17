# Jan: zadania

**Twoja rola:** jesteś osobą „do doskoku”. Masz swoją listę konkretnych, mniejszych zadań, które razem domykają moduł: ustawienia, PDF, drobne ekrany, podpowiedzi i testy. Gdy ktoś z zespołu utknie, przechodzisz do pomocy. Dlatego Twoje zadania są ułożone tak, żeby każde dało się skończyć w 1–2 dni i odłożyć bez szkody.

**Na co uważać:** pracujesz w wielu miejscach aplikacji, więc łatwo wejść komuś w plik. Trzymaj się listy poniżej, a gdy musisz zmienić cudzy plik, zrób mały osobny PR i oznacz właściciela.

## Twoje pliki

- `app/admin/szkolenie/**`: ustawienia modułu
- `app/trener/[trainingId]/konspekt/druk/**` i `components/session-plans/print-*.tsx`: strona do druku i PDF
- sekcja `@media print` w `app/globals.css`
- `lib/training-program.ts`: zasady profili i podpowiedzi wiekowe
- `lib/attendance.ts`: lista obecności
- `components/surveys/**`: tylko zmiana z tematem treningu w ankiecie dla dzieci
- `e2e/staff/session-plan.spec.ts`: testy całego modułu

**Nie robisz migracji i nie zmieniasz `components/coach/quick-evaluation.tsx`.** To pliki Wiktora.

## Zanim zaczniesz (do 21 grudnia)

Baza będzie gotowa około **21 grudnia**. Do tego czasu możesz już robić rzeczy, które jej nie potrzebują:

- [ ] Przeczytaj `AGENTS.md`, `docs/zespol/README.md` i w specyfikacji sekcje 4, 5.1, 5.5 i 6.
- [ ] Zacznij **CSS do druku** (`@media print` w `globals.css`): ukrycie nawigacji, panelu dostępności, przycisku asystenta i widgetów zgłoszeń; białe tło, czarne obramowania, bloki nierozrywane między stronami.

## Tydzień 1 (17–23 grudnia): ustawienia i status na karcie treningu

### Ustawienia „Szkolenie” w panelu admina

Administrator klubu decyduje, czy klub korzysta z konspektów i czy jest w Programie Certyfikacji PZPN.

- [ ] Nowa sekcja w `/admin`: „Szkolenie”.
- [ ] Przełącznik „Konspekty treningów” (włączone domyślnie).
- [ ] Wybór profilu: „Standard” albo „Program Certyfikacji PZPN dla Szkółek Piłkarskich”, z jednym zdaniem opisu przy każdym.
- [ ] Dostęp tylko dla administratora klubu.

### Status konspektu na karcie treningu

- [ ] Na liście jednostek trenera (`/trener`) mały znacznik: „Konspekt: brak” (wyciszony), „Szkic”, „Gotowy”.
- [ ] Na ekranie treningu przycisk `ActionChip` „Konspekt”, prowadzący do edytora.
- [ ] Gdy moduł jest wyłączony w ustawieniach, nic z tego się nie pokazuje.

## Tydzień 2 (24 grudnia – 3 stycznia): PDF

To jedna z najważniejszych rzeczy dla klienta: kluby w programie PZPN muszą wgrywać konspekty jako **pliki PDF** do systemu PZPN.

**Jak to działa:** bez nowych bibliotek. Strona `/trener/[trainingId]/konspekt/druk` pokazuje konspekt jako dokument A4, a przycisk „Eksportuj PDF” otwiera okno drukowania, gdzie użytkownik wybiera „Zapisz jako PDF”.

- [ ] **Układ FORMA:** logo i nazwa klubu, styl FORMY w wersji do druku.
- [ ] **Układ PZPN** (`print-pzpn.tsx`), neutralny i tabelaryczny:
  - nagłówek: klub, trener, drużyna i kategoria, data, godzina, miejsce, temat, cel,
  - trzy tabele (część wstępna, główna, końcowa) z kolumnami: ćwiczenie i opis, organizacja, czas, wskazówki,
  - stopka: sprzęt, łączny czas, miejsce na podpis trenera.
- [ ] Wybór układu `?uklad=forma|pzpn`. Domyślny zależy od profilu klubu.
- [ ] Nazwa pliku: `Konspekt_<drużyna>_<RRRR-MM-DD>`.
- [ ] **Sprawdź na prawdziwych urządzeniach:** Chrome na komputerze, Safari na iPhonie, Chrome na Androidzie. Zapisz PDF i otwórz go.

**Gotowe, gdy:** PDF z konspektem o 8 blokach mieści się czytelnie na 1–2 stronach A4, a żaden blok nie jest przecięty między stronami.

## Tydzień 3 (4–10 stycznia): obecność, podpowiedzi i testy

### Lista obecności

FORMA już zapisuje nieobecność z powodem przy ocenie. PZPN wymaga listy w trzech stanach: obecny, nieobecny, usprawiedliwiony.

- [ ] `lib/attendance.ts`: zamiana danych z oceny na trzy stany (choroba, kontuzja i usprawiedliwiona → usprawiedliwiony; nieusprawiedliwiona → nieobecny).
- [ ] Widok listy obecności przy treningu z przyciskiem „Drukuj / PDF”. Tylko dla sztabu klubu, bo zawiera nazwiska dzieci.
- [ ] Baner dla trenera, gdy do zamknięcia listy w systemie PZPN zostało mniej niż 24 h (logikę daje Wiktor).

### Podpowiedzi wiekowe w edytorze

- [ ] W `lib/training-program.ts` zasady dla kategorii:
  - U6–U9: ostrzeżenie, gdy gry zajmują mniej niż próg z ustawień klubu (domyślnie 50% czasu),
  - U14 i starsi: ostrzeżenie, gdy trening nie kończy się grą o długości progu z ustawień (domyślnie 20 min).
- [ ] Ostrzeżenia nigdy nie blokują zapisu. Uzgodnij z Wiktorem, gdzie edytor je pokazuje.

### Testy modułu

- [ ] `e2e/staff/session-plan.spec.ts` (lista w specyfikacji, sekcja 7). Pisz testy równolegle z tym, jak kolejne części trafiają do `main`.

**Punkt kontrolny 10 stycznia:** ustawienia, status, PDF i testy etapu 1 scalone.

## Tydzień 4 (11–15 stycznia): dodatki i regresja

- [ ] **Temat w ankiecie dla dzieci**, za flagą `kids_survey_topic_enabled`: w wersji ankiety dla dzieci krótka linijka „Dziś ćwiczyliśmy: <temat>”. Nie zmieniaj pytań ani logiki zapisu ankiety.
- [ ] **Pełna regresja na telefonie** przed zamrożeniem: przejdź jako trener, koordynator i admin przez nowe ekrany na 360 px, w ciemnym motywie i przy powiększeniu 1.6×. Zapisz listę błędów i rozdziel ją z Wiktorem.
- [ ] Jeśli zostanie czas: proste schematy ćwiczeń na boisku (SVG w stylu FORMY), za flagą. To najniższy priorytet i może wejść po feriach.

## Kiedy przechodzisz do pomocy

Wiktor może Cię przesunąć na punktach kontrolnych:

- **3 stycznia**, jeśli edytor jest opóźniony: pomagasz przy edytorze, a podpowiedzi wiekowe idą po feriach.
- **10 stycznia**, jeśli etap 1 nie jest kompletny: najpierw domykasz etap 1, dodatki z tygodnia 4 czekają.

## Jak pracować z asystentem

Na początek każdej rozmowy:

> Przeczytaj `AGENTS.md`, `docs/zespol/ZADANIA_Jan.md` i `docs/SPEC_konspekty_etap1.md`. Pracuję tylko w plikach wymienionych w moim pliku z zadaniami. Nie twórz migracji i nie zmieniaj `quick-evaluation.tsx`. Dziś robimy: <zadanie z listy>. Najpierw pokaż plan i listę plików.

Przed PR-em: `npm run lint`, `npx tsc --noEmit`, `npm run test:e2e`. PR-y oznaczaj do recenzji Wiktora.
