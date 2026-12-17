# Zespół: moduł konspektów na ferie

Każdy ma swój plik z zadaniami. Zacznij od swojego, a potem przeczytaj resztę tej strony.

| Kto | Rola w skrócie | Plik |
|---|---|---|
| **Wiktor** | prowadzi projekt, robi bazę danych i najważniejsze ekrany trenera, scala zmiany | [ZADANIA_Wiktor.md](ZADANIA_Wiktor.md) |
| **Mateusz** | panel koordynatora: biblioteka ćwiczeń, plan cyklu, gotowość dokumentacji, analityka | [ZADANIA_Mateusz.md](ZADANIA_Mateusz.md) |
| **Jan** | „doskok”: ustawienia, PDF, drobne ekrany, testy, pomoc tam, gdzie się zatnie | [ZADANIA_Jan.md](ZADANIA_Jan.md) |

## Co budujemy, w jednym akapicie

Trener przed treningiem układa w FORMIE **konspekt**, czyli plan zajęć: cel oraz część wstępną, główną i końcową z ćwiczeniami. Ćwiczenia bierze z **biblioteki klubu** albo z gotowego **szablonu**. Konspekt może wyeksportować do **PDF**, także w układzie wymaganym przez PZPN, jeśli klub jest w Programie Certyfikacji. Po treningu, na koniec oceniania, trener odpowiada jednym kliknięciem, czy **cel został osiągnięty**. Koordynator układa **plan cyklu** (temat na każdy tydzień), widzi, **których konspektów brakuje**, i porównuje **plan z rzeczywistością**: cele, planowane obciążenie i odczucia zawodników z ankiet.

## Najważniejsze daty

| Data | Co |
|---|---|
| **21 grudnia** | baza danych gotowa i scalona; od tego dnia każdy pracuje na prawdziwych danych |
| **3 stycznia** | edytor konspektu i PDF działają |
| **10 stycznia** | etap 1 kompletny (wszystko, czego klient potrzebuje pierwszego dnia) |
| **13 stycznia** | etap 2 kompletny (plan cyklu, analityka, obecność, podpowiedzi wiekowe) |
| **15 stycznia** | **zamrożenie**: wdrożenie na produkcję i włączenie modułu klientowi |
| **18 stycznia** | najwcześniejszy możliwy start testów u klienta (pierwsza tura ferii) |

## Zasady, które obowiązują wszystkich

1. **Bazę zmienia tylko Wiktor.** Brakuje kolumny albo tabeli? Napisz do Wiktora, co i po co. Nie twórz migracji sam ani przez asystenta.
2. **Każdy pracuje w swoich plikach** (lista w swoim pliku z zadaniami). Jeśli musisz zmienić cudzy plik, zrób osobny mały PR i oznacz właściciela do recenzji.
3. **Nigdy bezpośrednio na `main`.** Gałąź → PR → zielony check E2E → scala Wiktor. PR-y małe, najwyżej na 1–2 dni pracy.
4. **Asystent AI zna zasady projektu** z `AGENTS.md`. Na początku każdej rozmowy z asystentem wskaż mu swój plik z zadaniami.
5. **Przed PR-em uruchom:** `npm run lint`, `npx tsc --noEmit`, `npm run test:e2e`. Czerwone testy = nie wysyłasz, tylko naprawiasz albo piszesz na czacie zespołu.
6. **Utknąłeś na dłużej niż pół dnia?** Napisz od razu. Lepiej przesunąć zadanie do kogoś innego niż stracić dzień przed terminem.
7. **Codziennie wieczorem jedna wiadomość na czacie zespołu:** co zrobiłeś, co jutro, co Cię blokuje. Trzy linijki wystarczą.

## Słowniczek

| Słowo | Znaczenie |
|---|---|
| **Konspekt** | plan jednego treningu: cel i trzy części z ćwiczeniami |
| **Blok** | jedno ćwiczenie w konspekcie: tytuł, czas, opis, organizacja, wskazówki |
| **Szablon** | zapisany konspekt bez daty, do ponownego użycia |
| **Biblioteka** | zbiór ćwiczeń klubu, z którego składa się konspekty |
| **Plan cyklu** | plan na kilka tygodni dla drużyny, z tematem na każdy tydzień |
| **Profil PZPN** | ustawienie klubu: włącza wymagane pola, układ PDF zgodny z PZPN i panel braków |
| **Gotowość dokumentacji** | lista treningów bez gotowego konspektu (tylko w profilu PZPN) |
| **Flaga / przełącznik** | ustawienie, które ukrywa niedokończoną funkcję przed klientem |
| **RLS** | zabezpieczenia w samej bazie: kto może czytać i zmieniać dane |

Szczegóły techniczne są w `docs/SPEC_konspekty_etap1.md` (co i jak budujemy) i w `docs/PLAN_zespolu_konspekty.md` (harmonogram, właściciele plików, SQL).
