# Dark Mode i opcje dostępności

## Ogólnie

Przycisk o kontroli accessability, wyrenderowany z layoutu root, żeby był dostępny na całą stronę, włączając w to demo, i zalogowane sesje.
Normalnie jest w lewyn dolnym rogu, ale przemieszcza się na górny lewy róg jak się zescrolluje całkowicie na dół.

Otworzenie **Ustawienia dostępności** wyjawie takie kontrolki:

1. **Korekcja widzenia barw** otwiera tryb zmiany barw/kontrastu.
2. **Powiększenie tekstu** otwiera slider z zoomem dla strony.
3. **Słońce/Księrzyc/** zmienia pomiędzy trybem ciemnym i jasmym.

Zoom i zmiany kolorów nie mogą być edytowane na raz.

Wszystkie funkcje działają ze sobą.

## Motyw i powiększenie tekstu

- Jasny i ciemny motyw działają niezależnie od wybranego trybu widzenia barw. Przycisk motywu zmienia kolory na całej stronie i zapamiętuje wybór.
- Zoom tekstu można ustawić od **0.8× do 1.6×**, co **0.1×**. Domyślne ustawienie to **1.0×**. Zmienia się rozmiar tekstu na stronie, w tym małe teksty 9px, 10px i 11px.
- Przy zoomie powyżej 1.0× włącza się też tryb czytelności, który pogrubia tekst.
- Kliknięcie już wybranego trybu widzenia barw wyłącza korekcję.

Preferencje są zapisywane w local storage przeglądarki: `forma-theme`, `forma-zoom` i `forma-color-vision`. Starsze ustawienie `forma-readability` jest nadal odczytywane jako zapasowe, jeśli nie ma zapisanego poziomu zoomu.

## Tryby widzenia barw

Tryby są ustawiane na głównym elemencie strony, więc zmieniają kolory w całej aplikacji, nie tylko w demo. Tam, gdzie potrzeba, są osobne wersje dla jasnego i ciemnego motywu.
Tryby były testowane na kilku zewnętrznych aplikacjach symulujących anomalnie widzenia kolorów. 

### Wysoki kontrast

Ten tryb zwiększa kontrast w całej aplikacji: tekstu, teł, przygaszonego tekstu, obramowań, pól formularzy, obwódek fokusu, paneli bocznych, wykresów i kolorów ocen. W jasnym motywie tekst jest ciemniejszy, a obramowania mocniejsze. W ciemnym motywie tekst i obramowania są jaśniejsze, a tła ciemniejsze.

Kolory ocen:

- **Powyżej (+):** żywy turkus, zamiast zielonego, aby dodać dodatkowy kontrast kolorowy mędzy nim a żółtym
- **Typowo (0):** intensywny żółty z lekkim odcieniem limonki, by datkowy kontrast kolorowy mędzy nim Czerwonym
- **Słabiej (−):** bardziej nasycona czerwień.

Trzy przyciski oceny mają wypełnienie w kolorze danej oceny i kontrastujący tekst. Te same style są w demo i w ocenie zawodników u trenera.

### Zaburzenia czerwono-zielone

Ogólna paleta przesuwa kolory kojarzone z zielenią lekko w stronę niebieskiego. Dodatkowe kolory ocen ułatwiają odróżnienie trzech wyborów:

- **Powyżej (+):** niebieski na karcie; przycisk ma pełne niebieskie wypełnienie i biały tekst.
- **Typowo (0):** intensywny żółty z ciemnym tekstem na przycisku i etykiecie karty. Obramowanie karty jest bardziej żółte w jasnym motywie; w ciemnym zostaje przy poprzednim odcieniu.
- **Słabiej (−):** przycisk ma pomarańczowo-czerwone wypełnienie i biały tekst. Kolory etykiety na karcie nie są odwrócone.

### Zaburzenia niebieskiego

Odcienie niebieskiego, błękitnego, cyjanowego, indygo i fioletowego korzystają z osobnej palety dla tego trybu.

- **Etykieta „Typowo (0)” na karcie:** ciemnoszara w jasnym motywie i jasnoszara w ciemnym, z kontrastującym tekstem i obramowaniem. Podświetlenie karty używa tego samego szarego koloru. Przycisk zachowuje dotychczasowe kolory.
- **Przycisk „Powyżej (+)”** ma bardziej intensywne zielone wypełnienie, a kanał niebieski jest zwiększony o 15% wartości kanału zielonego. Wypełnienie i obramowanie są osobno ustawione dla jasnego i ciemnego motywu.

## Demo i ocena u trenera

Style przycisków ocen i przesuwanej karty są wspólne dla publicznego demo i oceny u zalogowanego trenera. Karta używa tych samych kolorów dla etykiet, obramowania i poświaty. Te style działają też na ekranie trenera, gdy aplikacja jest połączona z bazą danych.

Tryby widzenia barw zostały przeze mnie sprawdzone w zewnętrznym programie i wyglądają, jakby działały dobrze. To test wizualny, a nie formalna certyfikacja dostępności.

## Gdzie jest to zaimplementowane

- Globalne kontrolki dostępności i zapisywanie preferencji: [components/ui/theme-toggle.tsx](./components/ui/theme-toggle.tsx)
- Palety globalne i kolory ocen dla poszczególnych trybów: [app/globals.css](./app/globals.css)
- Publiczne demo oceny: [components/landing/eval-demo.tsx](./components/landing/eval-demo.tsx)
- Przyciski oceny u trenera: [components/coach/quick-evaluation.tsx](./components/coach/quick-evaluation.tsx)
- Wspólna karta oceny do przesuwania: [components/coach/tinder-card.tsx](./components/coach/tinder-card.tsx)
- Globalne umieszczenie przycisku dostępności: [app/layout.tsx](./app/layout.tsx)