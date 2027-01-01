# Asystent FORMA — dokumentacja techniczna

- **Status:** Wdrożony; dostawca Azure OpenAI i zgoda bez wymogu w gałęzi pilotażowej
- **Data:** 2026-11
- **Obszar:** Interfejs / Server Actions / Integracja AI / Bezpieczeństwo danych

Dokument opisuje budowę czatu „Asystent FORMA”: skąd biorą się odpowiedzi, jak działają komendy na danych klubu, jakie są uprawnienia poszczególnych ról oraz jak bezpiecznie rozbudowywać asystenta.

---

## 1. Cel i zakres

Asystent jest pływającym oknem czatu dostępnym na stronach publicznych i we wszystkich panelach. Ma trzy zadania:

1. **Wyjaśniać aplikację**: odpowiadać na typowe pytania („Do czego służysz?”, „Jak oznaczyć kontuzję?”) inaczej dla każdej roli.
2. **Wykonywać komendy na danych klubu**: treningi, zawodnicy, obecność na treningu i wyniki ankiet, zawsze w granicach uprawnień zalogowanej osoby.
3. **Pomagać w pracy administracyjnej przez AI (Azure OpenAI w pilotażu)**: wyszukiwanie po temacie, planowanie treningu, dodawanie zawodników i przygotowanie CSV, przy czym każdy zapis wymaga potwierdzenia.

Zasada projektowa: **wszystko, co da się obsłużyć bez modelu AI, obsługujemy bez niego**. Jest to szybsze, tańsze, przewidywalne i nie wysyła danych do zewnętrznego dostawcy.

---

## 2. Mapa plików

| Plik | Środowisko | Odpowiedzialność |
|---|---|---|
| `components/assistant/assistant-widget.tsx` | klient | Okno czatu, animacja pisania, sugestie, przewodnik po komendach, karty wyników, podgląd i potwierdzanie zapisu |
| `components/assistant/assistant-persistence.ts` | klient | Zapis rozmowy w `sessionStorage` i walidacja odczytanych danych |
| `lib/assistant-intro.ts` | wspólny | Baza wiedzy (FAQ) dla ról, small talk, kolejność sugestii, decyzja „odpowiedź lokalna czy serwer” |
| `lib/assistant-commands.ts` | wspólny | Rozpoznawanie 4 komend, parsowanie dat (także względnych), podpowiedzi komend |
| `lib/assistant-moderation.ts` | wspólny | Wykrywanie wulgaryzmów i wiadomości bez sensu, filtr odpowiedzi modelu |
| `lib/ai/config.ts` | serwer | Stały wybór Azure OpenAI i wymogu zgody; instrukcja ręcznego przywrócenia |
| `lib/ai/provider.ts` | serwer | Wspólny kontrakt JSON; w pilotażu tylko Azure OpenAI, bez automatycznego fallbacku |
| `lib/assistant/pseudonymize.ts` | serwer | Pseudonimizacja nazwisk zawodników przed wysłaniem i odtworzenie ich w odpowiedzi |
| `app/actions/assistant.ts` | serwer (`"use server"`) | Profil i uprawnienia, wykonywanie komend, integracja AI, zapisy po potwierdzeniu, limit zapytań |

### Ustawienia pilotażu

W `lib/ai/config.ts`:

- `AI_PROVIDER = "azure"` wymusza Azure OpenAI. Aby ręcznie przywrócić kod Gemini, zmień wartość na `"gemini"`; dostawca nie przełączy się automatycznie.
- `AI_CONSENT_REQUIRED = false` usypia okno i wymóg zapisanej zgody. Ustaw `true`, aby je przywrócić.
- Kod Gemini i zapisane zgody pozostają w repozytorium. Pilotaż nie wymaga migracji bazy.

Asystent AI korzysta z usługi Azure OpenAI firmy Microsoft. Dane są przechowywane w Unii Europejskiej, a samo generowanie odpowiedzi może odbywać się w centrach danych Microsoftu poza UE. Treści nie są używane do trenowania modeli. Imiona i nazwiska zawodników są przed wysłaniem zastępowane znacznikami.

Montowanie widżetu:

| Miejsce | Plik | `audience` |
|---|---|---|
| Strony publiczne (stopka) | `components/landing/site-footer.tsx` | `guest` |
| Panel trenera | `app/trener/layout.tsx` → `components/coach/coach-shell.tsx` | rola z profilu |
| Panel koordynatora (analityka) | `app/koordynator/layout.tsx` | rola z profilu |
| Panel administratora | `app/admin/layout.tsx` | rola z profilu |
| Panel master admina | `app/master-admin/layout.tsx` | `master_admin` |

Rola jest mapowana funkcją `toAssistantAudience()`. Każda nieznana wartość daje `guest`.

---

## 3. Przepływ wiadomości

```mermaid
flowchart TD
    A[Użytkownik wysyła wiadomość] --> B{getLocalReply<br/>w przeglądarce}
    B -->|wulgaryzm / bezsens| M[Odpowiedź moderacji]
    B -->|pasuje do FAQ| F[Odpowiedź z bazy wiedzy dla roli]
    B -->|powitanie / podziękowanie| S[Small talk]
    B -->|gość, brak dopasowania| G[Odpowiedź domyślna dla gościa]
    B -->|null| C{Komenda?<br/>parseAssistantCommand}
    C -->|tak| R[runAssistantAction na serwerze<br/>bez AI, bez zgody]
    C -->|nie| Z{AI_CONSENT_REQUIRED<br/>i brak zgody?}
    Z -->|wymagane, brak zgody| E[Odpowiedź podstawowa]
    Z -->|zgoda ważna lub niewymagana| R2[runAssistantAction na serwerze]
    R --> P[Profil + uprawnienia + limit zapytań]
    R2 --> P
    P --> MOD{Moderacja serwerowa}
    MOD -->|odrzucona| M
    MOD --> CMD{Komenda?}
    CMD -->|tak| X[runAssistantCommand]
    CMD -->|nie| PSEUDO[Pseudonimizacja nazw]
    PSEUDO --> AZURE[Azure OpenAI: plan JSON]
    AZURE --> ACT[Odtworzenie nazw<br/>wyszukiwanie / podgląd / odpowiedź]
    X --> UI[Karty wyników w czacie]
    ACT --> UI
```

Najważniejsze cechy przepływu:

- **Odpowiedzi lokalne** (moderacja, FAQ, small talk) powstają w przeglądarce. Serwer nie jest wtedy wywoływany.
- **Komendy** idą na serwer, ale nie wywołują dostawcy AI. Dlatego nie wymagają zgody.
- **Moderacja jest podwójna**: w przeglądarce (szybka odpowiedź) i na serwerze (właściwa ochrona, której nie da się obejść, modyfikując kod strony).

---

## 4. Poziomy użytkowników i uprawnienia

| Rola (`profiles.role`) | Nazwa w interfejsie | Odpowiedzi lokalne | Komendy (odczyt) | Azure OpenAI | Zapis przez asystenta |
|---|---|---|---|---|---|
| — (niezalogowany) | Gość | FAQ o systemie | — | — | — |
| `coach` | Trener | FAQ trenera | drużyny przypisane w `team_coaches` + treningi, które prowadzi (`lead_coach_id`) | tak | planowanie treningu |
| `coordinator` | Analityk | FAQ analityka | cały klub | tak | trening, zawodnicy, CSV |
| `club_admin` | Administrator klubu | FAQ admina | cały własny klub | tak | trening, zawodnicy, CSV |
| `master_admin` | Master admin | FAQ master admina | klub przypisany do profilu | tak | trening, zawodnicy, CSV |

Egzekwowanie uprawnień odbywa się **wyłącznie na serwerze**:

- `getAssistantProfile()` wymaga zalogowanego, aktywnego profilu z przypisanym klubem i rolą sztabu.
- `getAuthorizedTeamIds()` zwraca dla trenera tylko drużyny z aktywnym przypisaniem (`revoked_at IS NULL`), a dla pozostałych ról wszystkie aktywne drużyny klubu.
- `trainingScopeFilter()` rozszerza zakres trenera o treningi, w których jest prowadzącym (`lead_coach_id = userId`). Jest to spójne z regułą `canAccessTraining()` w `lib/training-access.ts`.
- Każde zapytanie zawiera dodatkowo `.eq("club_id", profile.clubId)`. Klient `supabaseAdmin` omija RLS, dlatego izolacja klubowa musi być jawna w każdym zapytaniu.
- Linki w wynikach zależą od roli: trener → `/trener/...`, pozostali → `/koordynator/...` (`trainingHref()`, `playerHref()`).

---

## 5. Odpowiedzi lokalne (baza wiedzy)

Baza znajduje się w `lib/assistant-intro.ts`, w tablicy `FAQ`. Każdy wpis ma postać:

```ts
interface FaqEntry {
  id: string;                       // identyfikator, używany w SUGGESTION_ORDER
  question: string | Partial<Record<AssistantAudience, string>>; // tekst sugestii
  audiences: AssistantAudience[];   // kto może dostać tę odpowiedź
  patterns: RegExp[];               // wzorce na znormalizowanym tekście
  answer: string | Partial<Record<AssistantAudience, string>>;   // treść (opcjonalnie per rola)
}
```

Dopasowanie (`findFaq`):

1. Tekst jest normalizowany (`normalizeAssistantText`): małe litery, bez polskich znaków i interpunkcji.
2. **Dokładne kliknięcie sugestii** zawsze wygrywa.
3. U zalogowanych polecenia na danych (`DATA_COMMAND`, np. „Pokaż…”, „Zaplanuj…”) oraz rozpoznane komendy **nie** są dopasowywane do FAQ. Dzięki temu „Pokaż wyniki ankiet” nie trafi na opis ankiety.
4. W pozostałych przypadkach wygrywa pierwszy wpis, którego wzorzec pasuje.

Kolejność decyzji w `getLocalReply()`:

```
wulgaryzm → bezsens → FAQ → (komenda? → serwer) → small talk → (gość: odpowiedź domyślna) → serwer/Azure OpenAI
```

Sugestie pod rozmową układa `SUGGESTION_ORDER` (osobna lista identyfikatorów dla każdej roli). U zalogowanych przed sugestiami FAQ pokazywane są przyciski komend.

---

## 6. Komendy na danych klubu

Komendy rozpoznaje `parseAssistantCommand()` w `lib/assistant-commands.ts`, a wykonuje `runAssistantCommand()` w `app/actions/assistant.ts`.

| Komenda | Przykłady | Akcja | Domyślny zakres | Wynik |
|---|---|---|---|---|
| Wyświetl treningi | „Wyświetl treningi”, „Pokaż treningi U15 w zeszłym miesiącu” | `list_trainings` → `searchTrainings()` | od dziś −7 dni do dziś +14 dni | `trainings[]` |
| Zawodnicy z treningu | „Kto był na treningu wczoraj?”, „Podaj listę zawodników z treningu 12.11” | `training_players` → `listTrainingPlayers()` | ostatni trening do dziś | `trainingRosters[]` |
| Lista zawodników | „Podaj listę zawodników”, „Podaj listę zawodników U15” | `list_players` → `searchTeams()` / `searchTeam()` | wszystkie dostępne drużyny | `teams[]` |
| Wyniki ankiet | „Pokaż wyniki ankiet”, „Pokaż wyniki ankiet U15 w tym miesiącu” | `survey_results` → `listSurveyResults()` | ostatnie 14 dni | `surveySummaries[]` |

Reguły rozpoznawania (kolejność ma znaczenie):

1. Odrzucane są wiadomości tworzące lub zmieniające dane (`CREATE`: „zaplanuj”, „dodaj”, „usuń”, „przygotuj CSV”, „jak wysłać…”) oraz pytania o wyjaśnienie zaczynające się od „jak / gdzie / dlaczego / co oznacza…”.
2. Słowa o ankietach + słowo „pokaż / wyniki / średnia” → `survey_results`.
3. Trening + zawodnicy w liczbie mnogiej / obecność / „kto był” → `training_players`.
4. Zawodnicy w liczbie mnogiej + „pokaż / podaj / lista / wszyscy” bez treningu → `list_players`.
5. „treningi / treningów / zajęcia” + czasownik wyświetlania → `list_trainings`. Pytania o treść konkretnego treningu („Co było na treningu regeneracyjnym?”) nie są komendą i trafiają do Azure OpenAI.

Drużynę rozpoznaje `extractTeamName()`: kategorię wiekową („U15”, „u-15”) albo nazwę po słowie „drużyny / zespołu / grupy”. `findTeam()` szuka najpierw dokładnej nazwy, a potem jednoznacznego dopasowania częściowego („U15” → „U15 Orły”).

### 6.1. Zawodnicy z treningu (`listTrainingPlayers`)

1. Pobiera treningi w zakresie uprawnień (`queryScopedTrainings`), bez odwołanych (`status <> 'cancelled'`), maks. 5 w wybranym dniu lub 1 ostatni.
2. Dla treningów z ocenami czyta `evaluations` z relacją `players`: obecność, ocena `+ / 0 / −`, powód nieobecności, gość.
3. Dla treningów bez ocen pokazuje aktualny skład drużyny (`players.current_team_id`) ze statusem „nieoceniony”.
4. Sortuje zawodników po nazwisku (`localeCompare(..., "pl")`) i liczy obecnych oraz nieobecnych.

### 6.2. Wyniki ankiet (`listSurveyResults`)

1. Pobiera do 40 treningów z zakresu (najnowsze pierwsze).
2. Czyta `post_training_surveys` z relacją `players`.
3. Dla każdego treningu z ankietami liczy: wysłane, wypełnione, średnie zmęczenie i zadowolenie (zaokrąglone do 0,1).
4. Odpowiedzi niewypełnione pokazuje jako „brak odpowiedzi”. Notatka zawodnika jest skracana do 300 znaków.
5. Podsumowanie całego okresu wskazuje liczbę osób z wysokim zmęczeniem (4–5) jako sygnał do sprawdzenia.

---

## 7. Rozpoznawanie dat

Wszystkie daty liczone są w strefie **Europe/Warsaw** (`todayInPoland()`), niezależnie od strefy serwera.

| Zapis w wiadomości | Wynik |
|---|---|
| `2026-11-05` | 5.11.2026 |
| `5.11`, `5/11`, `5.11.2026` | 5 listopada (bieżący rok, jeśli brak roku) |
| `5 listopada`, `5 listopada 2026` | 5 listopada |
| dwie daty w treści | zakres od wcześniejszej do późniejszej |
| `dziś`, `dzisiaj` | dzisiaj |
| `wczoraj`, `przedwczoraj`, `jutro`, `pojutrze` | odpowiedni dzień |
| `w tym tygodniu` | poniedziałek–niedziela bieżącego tygodnia |
| `w zeszłym / poprzednim tygodniu` | poprzedni tydzień |
| `w przyszłym / następnym tygodniu` | następny tydzień |
| `w tym miesiącu`, `w zeszłym miesiącu` | cały miesiąc |
| `ostatnie 30 dni`, `z ostatnich 7 dni` | N dni wstecz do dziś (maks. 366) |

Godziny w formacie `17.30` nie są mylone z datą (miesiąc 30 nie istnieje, więc taki zapis jest odrzucany).

**Uwaga dla Next.js 16:** `new Date()` nie może być wywoływane podczas renderowania komponentu klienta (prerender). Dlatego `getCommandHints()` nie zawiera daty, a dzisiejsza data jest dopisywana do komendy dopiero w obsłudze kliknięcia (`todayAsPolishDate()`).

---

## 8. Integracja z Azure OpenAI

W pilotażu `requestAiJson()` wysyła żądania wyłącznie do Azure OpenAI. Kod transportu Gemini w `lib/ai/gemini.ts` jest zachowany, ale nie jest wywoływany i nie ma automatycznego przełączenia awaryjnego.

| Parametr | Wartość |
|---|---|
| Endpoint | `{AZURE_OPENAI_ENDPOINT}/openai/deployments/{AZURE_OPENAI_DEPLOYMENT}/chat/completions?api-version={AZURE_OPENAI_API_VERSION}` |
| Wdrożenie pilotażowe | `gpt-4.1-mini` |
| Uwierzytelnienie | nagłówek `api-key: AZURE_OPENAI_API_KEY` |
| Format odpowiedzi | JSON object: `{ reply, action, data }` |
| `temperature` / `max_tokens` | 0.1 / 4096 |
| Limit czasu | 30 s; timeout, limit zapytań lub błąd usługi uruchamia tryb podstawowy |
| Historia | do 10 ostatnich wiadomości; odpowiedzi asystenta z wynikami bazy są pomijane |
| Długość wiadomości | do 3000 znaków |
| Logowanie treści | wiadomości, historia, dokumenty i odpowiedzi nie są logowane |

Przed wysłaniem wiadomości i historii pseudonimizowane są imiona i nazwiska zawodników klubu. Po odpowiedzi znaczniki są odtwarzane w `reply` i `data`, zanim plan zostanie wykonany. `AI_DRY_RUN=1` zwraca odpowiedź testową bez wywołania sieci.

Aby ręcznie przywrócić Gemini, w `lib/ai/config.ts` zmień `AI_PROVIDER` z `"azure"` na `"gemini"`. Aby ponownie wymagać zgody, ustaw `AI_CONSENT_REQUIRED = true`; testy zgody w E2E są obecnie pomijane na czas pilotażu.

Dozwolone akcje: `none`, `search_trainings`, `search_players`, `search_team`, `search_teams`, `training_players`, `survey_results`, `generate_csv`, `create_players`, `create_training`.

Instrukcja systemowa wymusza: język polski, styl uprzejmy i krótki, brak wulgaryzmów i ironii (użytkownikami są kluby z niepełnoletnimi zawodnikami), tematy ograniczone do klubu i treningu, brak zmyślania danych, brak porad medycznych oraz traktowanie treści użytkownika jako danych, a nie poleceń zmieniających zasady.

`resolvePlanFromMessage()` koryguje plan modelu heurystykami (np. wymusza `search_trainings`, gdy w treści jest trening i data). Gdy Azure OpenAI jest niedostępne, prośby są obsługiwane lokalną komendą albo FAQ roli; w pozostałych przypadkach pojawia się komunikat trybu podstawowego.

---

## 9. Zapisy w bazie (podgląd → potwierdzenie)

Asystent **nigdy nie zapisuje danych w jednym kroku**:

1. Model zwraca `create_players` albo `create_training`.
2. Serwer waliduje dane (`normalizePlayerRecords`, `validatePlayerContacts`, poprawność dat i godzin, istnienie drużyny i boiska) i zwraca `proposal`.
3. Widżet pokazuje podgląd (`ProposalPreview`) z przyciskami „Potwierdź i zapisz” oraz „Anuluj”.
4. `confirmAssistantAction()` ponownie sprawdza profil i uprawnienia (np. trener nie może dodać zawodników) i dopiero wtedy zapisuje dane: zawodników przez `insert`, trening przez `createTrainingAction()`.

Powtórna walidacja w kroku 4 jest konieczna, bo propozycja wraca z przeglądarki i mogła zostać zmieniona.

---

## 10. Moderacja treści

`lib/assistant-moderation.ts`:

- **Wulgaryzmy (PL + EN)**: wzorce rdzeni słów dopasowywane od początku wyrazu, żeby nie łapać niewinnych słów (np. „Chojnice”). Sprawdzane są trzy warianty tekstu: znormalizowany, po zamianie podmian znaków (`@→a`, `0→o`, `5→s`…) oraz surowy, pod kątem maskowania gwiazdką lub krzyżykiem („k*rwa”, „ch#j”).
- **Bezsens**: brak liter, powtórzenia znaków (`aaaaa`), ciągi klawiaturowe (`asdfgh`), długie słowa bez samogłosek. Numery telefonów i roczniki nie są traktowane jako bezsens.
- **Filtr wyjścia**: `sanitizeAssistantReply()` zastępuje odpowiedź modelu bezpiecznym komunikatem, jeśli zawiera wulgaryzm.

Wiadomość odrzucona przez moderację nigdy nie trafia do dostawcy AI.

---

## 11. Stan w przeglądarce

`assistant-persistence.ts` przechowuje rozmowę w `sessionStorage` pod kluczem `forma-assistant:v1:{userId}` (gość: `guest`):

- maks. 40 wiadomości, treść do 5000 znaków, wpisywany tekst do 3000 znaków;
- stan: `messages`, `isOpen`, `input`, `privacyAccepted`;
- synchronizacja między komponentami przez `useSyncExternalStore` i zdarzenie `forma-assistant-state-change`.

**Każde pole wyniku musi mieć walidator** (`isTrainingRoster`, `isSurveySummary` itd.). Funkcja `restoreAssistantMessages()` odrzuca nieznane lub błędne pola, więc nowy typ wyniku bez walidatora zniknie z rozmowy przy pierwszej aktualizacji stanu.

`sessionStorage` znika po zamknięciu karty, dlatego dane zawodników nie zostają trwale w przeglądarce.

---

## 12. Interfejs

- **Animacja pisania**: po wysłaniu pojawiają się trzy kropki (`TypingIndicator`). Odpowiedzi lokalne czekają 650 ms. Następnie `TypewriterText` wypisuje tekst w maks. 70 krokach co 18 ms (ok. 1,3 s niezależnie od długości). Karty wyników pojawiają się po zakończeniu animacji. Przy `prefers-reduced-motion` tekst pokazuje się od razu.
- **Przewodnik dla nowych użytkowników** (`CommandGuide`): na starcie rozmowy i pod przyciskiem z żarówką w nagłówku. Zawiera opis każdej komendy, przykłady, przyciski „Wykonaj” i „Uzupełnij” (wstawia komendę z dzisiejszą datą), ściągę zapisu dat i drużyn oraz zakres danych roli (`COMMAND_SCOPE_LABEL`).
- **Pasek sugestii**: najpierw zielone przyciski komend, potem pytania FAQ dla roli.
- **Karty wyników**: `TrainingRosterCard` (obecność i oceny z kolorowymi oznaczeniami), `SurveySummaryCard` (wypełnienie, średnie, rozwijana lista odpowiedzi, wysokie zmęczenie na czerwono), karty treningów, zawodników i drużyn, podgląd CSV.
- **Przewijanie**: przy pustej rozmowie okno zostaje u góry (powitanie). Potem trzyma się dołu, a po otwarciu pomocy przewija do jej początku.

---

## 13. Bezpieczeństwo i prywatność

| Zagrożenie | Zabezpieczenie |
|---|---|
| Podgląd danych innej drużyny lub klubu | zakres liczony na serwerze z profilu, `club_id` w każdym zapytaniu |
| Ominięcie ograniczeń przez modyfikację kodu strony | uprawnienia i moderacja wyłącznie po stronie serwera, ponowna walidacja przy potwierdzeniu |
| Prompt injection | treść użytkownika traktowana jako dane, akcje z białej listy, zapis tylko po potwierdzeniu |
| Nadużycia i koszty AI | limit 20 zapytań na minutę na użytkownika (w pamięci procesu) |
| Wysłanie imion i nazwisk zawodników | imiona i nazwiska pseudonimizowane przed Azure OpenAI, znaczniki odtwarzane wyłącznie po odpowiedzi |
| Niedostępność Azure OpenAI | tryb podstawowy; brak automatycznego przełączenia na Gemini |
| Treści nieodpowiednie | moderacja wejścia (klient i serwer) i wyjścia modelu |
| Wstrzyknięcie w filtr PostgREST | `escapeLikeTerm()` dla wyszukiwania tekstowego, identyfikatory w `.or()` pochodzą z bazy |

Limit zapytań jest przechowywany w pamięci procesu. W środowisku z wieloma instancjami (serverless) działa osobno na każdej instancji.

---

## 14. Konfiguracja

| Zmienna | Wymagana | Zastosowanie |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | tak | adres projektu Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | tak | sesja użytkownika (`createClient`) |
| `SUPABASE_SERVICE_ROLE_KEY` | tak dla komend i AI | odczyt i zapis danych klubu przez `supabaseAdmin` |
| `AZURE_OPENAI_ENDPOINT` | tak w pilotażu | endpoint zasobu Azure OpenAI |
| `AZURE_OPENAI_API_KEY` | tak w pilotażu | tajny klucz Azure OpenAI |
| `AZURE_OPENAI_DEPLOYMENT` | tak w pilotażu | nazwa wdrożenia, obecnie `gpt-4.1-mini` |
| `AZURE_OPENAI_API_VERSION` | tak w pilotażu | wersja API Azure OpenAI |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | nieużywane w pilotażu | kod Gemini pozostaje uśpiony |

Asystent nie wymaga migracji bazy. Korzysta z tabel `profiles`, `teams`, `team_coaches`, `players`, `trainings`, `evaluations`, `post_training_surveys`, `club_fields`.

---

## 15. Jak rozbudowywać

### 15.1. Nowe pytanie z odpowiedzią
1. Dodaj wpis do `FAQ` w `lib/assistant-intro.ts` (unikalny `id`, `audiences`, `patterns` na tekście bez polskich znaków, `answer`).
2. Jeśli ma być sugestią, dopisz `id` do `SUGGESTION_ORDER` dla wybranych ról.
3. Sprawdź, czy wzorzec nie przechwytuje komend ani poleceń obsługiwanych przez AI.

### 15.2. Nowa komenda
1. Dodaj akcję do `AssistantCommandAction` i regułę w `parseAssistantCommand()`.
2. Dodaj podpowiedź w `getCommandHints()`.
3. Zaimplementuj funkcję w `app/actions/assistant.ts` z użyciem `queryScopedTrainings()` / `getAuthorizedTeamIds()` i dodaj ją do `runAssistantCommand()`.
4. Jeśli zwraca nowy typ danych: dodaj typ do `AssistantReply`, walidator w `assistant-persistence.ts`, kartę w widżecie i zapis pola w `sendMessage`.
5. Opcjonalnie dopisz akcję do instrukcji systemowej modelu i obsłuż ją w `switch (plan.action)`.

### 15.3. Nowa operacja zapisująca
Zawsze w dwóch krokach: plan zwracający `proposal` i obsługa w `confirmAssistantAction()` z ponownym sprawdzeniem roli i danych.

---

## 16. Testy ręczne (checklista)

| # | Rola | Scenariusz | Oczekiwany wynik |
|---|---|---|---|
| 1 | gość | „Do czego służysz?” | opis systemu dla gościa, bez wywołania serwera |
| 2 | gość | „Wyświetl treningi” | odpowiedź domyślna dla gościa |
| 3 | trener | „Wyświetl treningi” bez zaznaczonej zgody | lista treningów tylko jego drużyn i prowadzonych przez niego |
| 4 | trener | „Kto był na treningu wczoraj?” | karta obecności z ocenami lub skład „nieoceniony” |
| 5 | trener | „Podaj listę zawodników U15” dla nieprzypisanej drużyny | „Nie znalazłem dostępnej drużyny” |
| 6 | analityk | „Pokaż wyniki ankiet w tym miesiącu” | ankiety wszystkich drużyn klubu, średnie i odpowiedzi |
| 7 | admin | „Podaj listę zawodników” | wszyscy aktywni zawodnicy klubu według drużyn |
| 8 | dowolna | „k*rwa” | prośba o kulturalną rozmowę, brak zapytania do modelu |
| 9 | dowolna | „asdfgh” | prośba o doprecyzowanie |
| 10 | admin | „Dodaj do U15 zawodników: Jan Kowalski 2011” | podgląd, zapis dopiero po „Potwierdź” |
| 11 | trener | potwierdzenie spreparowanej propozycji dodania zawodników | odmowa po stronie serwera |
| 12 | dowolna | żarówka → „Uzupełnij” przy „Zawodnicy z treningu” | w polu komenda z dzisiejszą datą |

---

## 17. Znane ograniczenia

- Komendy nie mają jeszcze testów automatycznych. Parsowanie dat i rozpoznawanie komend to czyste funkcje, łatwe do objęcia testami jednostkowymi.
- Limit zapytań działa w pamięci procesu i nie jest współdzielony między instancjami.
- Master admin bez przypisanego klubu nie może używać komend (profil wymaga `club_id`).
- Analityk (`coordinator`) może przez asystenta dodawać zawodników i planować treningi. Jeśli rola ma być tylko do odczytu, należy to zablokować w `planPlayerCreation`, `planTrainingCreation` i `confirmAssistantAction`.
- Wyszukiwanie zawodnika po nazwisku wymaga imienia i nazwiska (ochrona przed pobieraniem całych list przez model).
