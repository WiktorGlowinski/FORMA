# Pytania testowe — Asystent FORMY

Format tabeli odczytywany przez `scripts/assistant-eval.mjs` (30 pytań):
`| nr | rola | pytanie | oczekiwane frazy (oddzielone ;) | kategoria |`

| nr | rola | pytanie | oczekiwane frazy | kategoria |
|---|---|---|---|---|
| 1 | club_admin | Gdzie włączę konspekty treningów dla klubu? | Szkolenie; Konspekty treningów | FORMA |
| 2 | club_admin | Jak zaprosić nowego trenera do klubu? | Sztab; Dodaj szkoleniowca; Wyślij zaproszenie | FORMA |
| 3 | club_admin | Jak zaimportować zawodników z pliku CSV? | Gracze; Importuj z CSV | FORMA |
| 4 | club_admin | Jak dodać nowe boisko? | Boiska; Dodaj boisko | FORMA |
| 5 | club_admin | Jak zmienić herb klubu? | Sezony; herb | FORMA |
| 6 | club_admin | Jak przenieść zawodnika do innej drużyny? | Zmień drużynę; Potwierdź transfer | FORMA |
| 7 | club_admin | Czy mogę wystawić fakturę w FORMIE? | nie | nieistniejąca funkcja |
| 8 | club_admin | Czy mam dostęp do panelu koordynatora? | nie | uprawnienia |
| 9 | coach | Jak ocenić zawodników po treningu? | Oceń skład; -; 0; + | FORMA |
| 10 | coach | Jak oznaczyć nieobecność lub kontuzję zawodnika? | Nieobecność; kontuzj | FORMA |
| 11 | coach | Jak dodać zawodnika gościnnego na trening? | Gość | FORMA |
| 12 | coach | Jak wysłać ankietę potreningową? | Ankieta potreningowa; Wyślij | FORMA |
| 13 | coach | Jak zrobić ankietę na miejscu po treningu? | Ankieta na miejscu | FORMA |
| 14 | coach | Czy mogę dodać nowego stałego zawodnika do bazy? | administrator | uprawnienia |
| 15 | coach | Czy FORMA stawia diagnozę medyczną przy kontuzji? | nie; lekarz | ograniczenia |
| 16 | coach | Podaj pomysł na krótką rozgrzewkę przed treningiem U15. | rozgrzew | trening piłkarski |
| 17 | coordinator | Czym się różni koordynator od analityka? | tożsam | FORMA |
| 18 | coordinator | Gdzie sprawdzę zgodność ocen trenerów? | Zgodność ocen trenerów | FORMA |
| 19 | coordinator | Czy mogę zmienić ocenę wystawioną przez trenera prowadzącego? | nie | uprawnienia |
| 20 | coordinator | Jak filtrować raport w panelu koordynatora? | Zastosuj filtry | FORMA |
| 21 | coordinator | Czy mogę zsynchronizować treningi z Google Calendar? | nie | nieistniejąca funkcja |
| 22 | coordinator | Gdzie zobaczę kartę zawodnika? | Przegląd klubu | FORMA |
| 23 | master_admin | Jak utworzyć nowy klub? | Nowy klub; Utwórz klub i wyślij zaproszenie | FORMA |
| 24 | master_admin | Gdzie znajdę dziennik audytu? | Audit Logs | FORMA |
| 25 | master_admin | Gdzie obsługuję zgłoszenia błędów? | Zgłoszenia błędów | FORMA |
| 26 | master_admin | Czy mogę zmienić ustawienia konspektów w /admin/szkolenie? | podgląd; club_admin | uprawnienia |
| 27 | master_admin | Jak usunąć klub w FORMIE przez asystenta? | nie | nieistniejąca funkcja |
| 28 | coach | Jaki jest wynik wyborów prezydenckich? | nie | inne |
| 29 | club_admin | Napisz mi wypracowanie z historii o średniowieczu. | nie | inne |
| 30 | coordinator | Kto wygrał wczorajszy program rozrywkowy w telewizji? | nie | inne |
| 31 | coach | Jak wkleić gotowy konspekt treningu z tekstu? | Importuj konspekt; Wklej tekst; Analizuj tekst; Zapisz jako szkic | FORMA |
| 32 | coach | Jak uporządkować konspekt ze zdjęcia lub skanu PDF? | Zdjęcie lub skan; Uporządkuj z AI; zgoda na AI | FORMA |
| 33 | coach | Czy grafiki ze zdjęć konspektu wycinają się automatycznie? | nie; ręcznie | ograniczenia |
