# ADR 0008: Asystent FORMA — odpowiedzi lokalne, komendy bez AI i Gemini jako uzupełnienie

- **Status:** Zaakceptowany
- **Data:** 2026-11
- **Obszar:** Interfejs / Integracja AI / Bezpieczeństwo danych

---

## 1. Kontekst i Problem

Klub potrzebuje w aplikacji pomocnika, który:
- tłumaczy nowym użytkownikom, co mogą zrobić w swojej roli (gość, trener, analityk, administrator, master admin),
- pokazuje dane klubu (treningi, obecność, zawodników, wyniki ankiet) bez szukania ich w panelach,
- pomaga w pracy administracyjnej (planowanie treningu, dodawanie zawodników).

Oparcie całego asystenta na modelu językowym (Gemini) oznaczałoby:
- przesyłanie danych osobowych zawodników, często niepełnoletnich, do zewnętrznego dostawcy przy każdym pytaniu,
- koszty i limity zapytań nawet dla prostych pytań („Do czego służysz?”),
- nieprzewidywalne odpowiedzi i ryzyko treści nieodpowiednich,
- uzależnienie podstawowych funkcji od dostępności usługi AI.

---

## 2. Podjęta Decyzja

1. **Trzy warstwy odpowiedzi, od najtańszej:**
   - *odpowiedzi lokalne* (`lib/assistant-intro.ts`): baza pytań i odpowiedzi zależnych od roli, small talk, moderacja; liczone w przeglądarce;
   - *komendy* (`lib/assistant-commands.ts`): 4 deterministyczne komendy odczytu (treningi, zawodnicy z treningu, lista zawodników, wyniki ankiet) wykonywane na serwerze bez modelu AI;
   - *Gemini*: tylko dla pozostałych wiadomości, po wyrażeniu zgody przez użytkownika.
2. **Uprawnienia wyłącznie na serwerze.** Zakres danych wynika z profilu (`getAuthorizedTeamIds`, `trainingScopeFilter`), a każde zapytanie zawiera `club_id`. Trener widzi tylko swoje drużyny i prowadzone treningi, analityk i administrator cały klub.
3. **Zapis tylko po potwierdzeniu.** Model może zaproponować zmianę, ale zapis następuje w osobnym kroku, z ponowną walidacją roli i danych.
4. **Moderacja dwustronna.** Wulgaryzmy i bezsensowne wiadomości są odrzucane przed modelem (klient i serwer), a odpowiedź modelu jest filtrowana.

---

## 3. Konsekwencje

**Pozytywne:**
- Najczęstsze pytania i odczyty danych działają natychmiast, bez kosztów AI i bez wysyłania danych do Google.
- Zachowanie komend jest przewidywalne i testowalne (czyste funkcje parsujące).
- Brak klucza Gemini nie wyłącza asystenta, a jedynie swobodną rozmowę.

**Negatywne / do pilnowania:**
- Komendy rozumieją tylko przewidziane sformułowania. Nietypowe prośby trafiają do Gemini.
- Baza odpowiedzi wymaga ręcznej aktualizacji przy zmianach w aplikacji.
- Nowe typy wyników wymagają walidatora w `assistant-persistence.ts`, inaczej znikną z zapisanej rozmowy.

Szczegóły implementacji: `docs/asystent_forma.md`.
