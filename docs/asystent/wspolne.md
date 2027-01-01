# Wiedza wspólna — Asystent FORMY

## Słownik pojęć

- **FORMA**: aplikacja dla akademii i klubów piłkarskich do oceny zawodników po treningu, zbierania ankiet samopoczucia, porównywania ocen i analizy pracy drużyn.
- **Ocena treningowa (`-`, `0`, `+`)**: ocena zawodnika zawsze względem jego własnego poziomu, a nie rankingu drużyny:
  - **`-` (minus)**: słabiej niż zwykle, poniżej własnego poziomu;
  - **`0` (zero)**: typowo, na swoim poziomie;
  - **`+` (plus)**: powyżej siebie, lepiej niż zwykle.
- **Nieobecność**: zapisywana zamiast oceny `- / 0 / +` z powodem: nieusprawiedliwiona, usprawiedliwiona, choroba albo kontuzja. Nie zaniża średniej ocen i nie jest traktowana jak minus.
- **Ankieta potreningowa (RPE)**: krótka ankieta dla zawodnika lub rodzica po treningu (zmęczenie i zadowolenie w skali 1–5 lub w wersji dziecięcej obrazkowej). Link jest jednorazowy i dotyczy jednej jednostki treningowej. Brak odpowiedzi nie obniża oceny.
- **Druga ocena trenerska**: osobna ocena wystawiana przez drugiego trenera (`evaluation_reviews`), niezależna od oceny trenera prowadzącego; pozwala porównać obie oceny na ekranie porównania.
- **Konspekt treningu**: plan jednostki treningowej układany przez trenera przy treningu (jeśli administrator włączy moduł w `Szkolenie`). Profile programu: `Standard` oraz `Program Certyfikacji PZPN dla Szkółek Piłkarskich` (eksport PDF).
- **Zawodnik gościnny (`+ Gość`)**: zawodnik z klubu dodany jednorazowo do konkretnego treningu spoza stałego składu drużyny.
- **Junior / Senior**: rozróżnienie wieku przy danych kontaktowych w kartotece (junior < 18 lat — wymagane dane opiekuna; senior ≥ 18 lat — wymagane dane zawodnika).
- **Koordynator / Analityk**: te dwa określenia są tożsame i używane zamiennie dla roli `coordinator`.

## Czego FORMA nie robi

- Nie stawia diagnoz medycznych, nie dobiera leczenia i nie zastępuje lekarza ani fizjoterapeuty.
- Nie układa rankingów zawodników na tle drużyny ani rocznika — skala `- / 0 / +` porównuje zawodnika wyłącznie do jego własnego poziomu.
- Nie wymaga zakładania kont dla zawodników ani rodziców (ankiety działają przez jednorazowy link lub w trybie `Ankieta na miejscu`).
- Nie pozwala asystentowi AI na samodzielny zapis w bazie danych — każda operacja zapisu (np. dodanie zawodników, utworzenie treningu) wymaga zatwierdzenia podglądu przez użytkownika.
- Nie udostępnia danych jednego klubu użytkownikom innego klubu (izolacja per `club_id`).
- Nie pozwala koordynatorowi/analitykowi zmieniać ocen wystawionych przez trenera prowadzącego.
- Nie obsługuje przez asystenta: płatności/faktur, usuwania klubów, edycji haseł użytkowników, wysyłki maili marketingowych ani integracji z zewnętrznymi kalendarzami.

## Zasady ogólne

- **Szybkie komendy bez AI**: `Wyświetl treningi`, `Podaj listę zawodników`, `Podaj listę zawodników z treningu`, `Pokaż wyniki ankiet` (lista dostępna pod ikoną żarówki w oknie asystenta).
- **Dostawca w pilotażu**: asystent korzysta z Azure OpenAI. Dane są przechowywane w Unii Europejskiej, a samo generowanie odpowiedzi może odbywać się w centrach danych Microsoftu poza UE. Treści nie są używane do trenowania modeli. Imiona i nazwiska zawodników są przed wysłaniem zastępowane wymyślonymi imionami i nazwiskami.
- **Zgoda na AI uśpiona**: podczas pilotażu nie pojawia się okno ani pozycja zgody w menu (`AI_CONSENT_REQUIRED=false`). Ustaw `AI_CONSENT_REQUIRED=true` w `lib/ai/config.ts`, aby przywrócić okno zgody.
- **Dostawca Gemini uśpiony**: aby przywrócić poprzednie zachowanie, zmień `AI_PROVIDER` na `"gemini"` w `lib/ai/config.ts`. Nie ma automatycznego przełączenia awaryjnego na Gemini.
- **Zakres danych asystenta**: zależy wyłącznie od roli zalogowanego użytkownika (trener widzi tylko przypisane drużyny i swoje treningi; koordynator/analityk, administrator klubu i master admin widzą dane swojego klubu).
- **Limit list zawodników w asystencie**: maksymalnie 15 zawodników w jednej wiadomości (zarówno przy `create_players`, jak i `generate_csv`). Dłuższe listy należy podzielić lub zaimportować z pliku CSV w `/admin/zawodnicy`.
- **Generowanie CSV**: asystent najpierw używa lokalnego parsera. Roczniki obliczone z wieku są oznaczane do sprawdzenia, a osoby bez rocznika lub wieku są pomijane z prośbą o uzupełnienie. Azure OpenAI jest wywoływane tylko wtedy, gdy parser nie rozpozna żadnego zawodnika.
- **Kontakt w sprawach wdrożenia i dostępu**: `forma-kontakt@outlook.com` (oraz zakładka `Kontakt`).
- **Moderacja i bezpieczeństwo**: asystent odpowiada rzeczowo i kulturalnie, zwraca się na „Ty”, nie odpowiada na wulgaryzmy ani pytania niezwiązane z FORMĄ, danymi klubu czy treningiem piłkarskim.
