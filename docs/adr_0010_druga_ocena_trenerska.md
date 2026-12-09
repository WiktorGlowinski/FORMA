# ADR 0010: Niezależna Ocena Jednostki przez Drugiego Trenera

- **Status:** Zaakceptowany
- **Data:** 2026-12
- **Obszar:** Domena Sportowa / Kalibracja Sztabu / Multi-Tenancy

---

## 1. Kontekst i Problem

W sztabach pracujących w parach (trener główny + asystent) potrzebna jest możliwość niezależnej oceny tych samych zawodników podczas treningu lub meczu kontrolnego, aby porównać obserwacje i kalibrować kryteria oceny (`+` / `0` / `-`).

Dotychczasowy model `evaluations` posiada unikalność `(training_id, player_id)` oraz logikę `upsert(..., { onConflict: "training_id,player_id" })`, a wszystkie statystyki, alerty, ankiety i status treningu opierają się na jednym oficjalnym zestawie ocen. Zmiana unikalności na `(training_id, player_id, evaluator_id)` naruszyłaby istniejące zapytania, statystyki i mechanizm obecności.

---

## 2. Podjęta Decyzja

1. **Osobne tabele `training_reviewers` oraz `evaluation_reviews`**:
   - Tabela `evaluations` pozostaje bez zmian i stanowi **jedyną oficjalną ocenę** prowadzącego trenera, na której opierają się statystyki, alerty, panel koordynatora i asystent.
   - Drugi trener (lub administrator/koordynator niebędący `lead_coach_id` treningu) zapisuje swoje oceny wyłącznie dla obecnych zawodników w `evaluation_reviews` z unikalnością `(training_id, player_id, reviewer_id)`.
   - Postęp i zakończenie oceny recenzenta śledzi tabela `training_reviewers` (`completed_at`).
2. **Ocena „w ciemno” (Blind Review)**:
   - Recenzent nie widzi ocen prowadzącego, dopóki nie zakończy własnej oceny (`completed_at`).
   - Trener prowadzący nie widzi ocen recenzenta, dopóki sam nie zamknie oceny jednostki (`trainings.evaluation_status = 'completed'`) oraz recenzent nie ustawi `completed_at`.
   - `club_admin` i `coordinator` widzą porównanie na ekranie `/trener/[trainingId]/porownanie`, gdy obie strony zakończą ocenianie.
3. **Brak łączenia ocen**:
   - System nie uśrednia ani nie scala ocen obu trenerów w jedną ocenę oficjalną — wynik porównania prezentuje wyłącznie procent zgodności oraz listę różnic (z wyróżnieniem dużych rozbieżności `+` vs `-`).
4. **Audyt i izolacja klubowa**:
   - Obie tabele mają włączone RLS izolujące dane po `club_id` oraz przypisaniu do drużyny, a zmiany w `evaluation_reviews` są rejestrowane w `audit_logs` przez trigger `audit_business_record_change()`.

---

## 3. Konsekwencje

### Zalety (Pozytywne)
- **Zero regresji**: istniejące statystyki, alerty, reset ocen oraz obsługa absencji pozostają nienaruszone.
- **Obiektywność obserwacji**: mechanizm „w ciemno” eliminuje sugerowanie się oceną drugiego trenera przed zakończeniem własnej pracy.
- **Wspólna obsługa treningów i meczów kontrolnych**: działa dla każdej nieodwołanej jednostki.

### Ograniczenia i Środki Zaradcze
- **Zależność od listy obecności prowadzącego**: drugi trener ocenia wyłącznie zawodników oznaczonych jako obecnych w `evaluations`, dlatego obecność musi zostać zapisana przez prowadzącego.
- **Ocena „w ciemno” jako zasada pracy sztabu**: przypisany trener drużyny ma na poziomie RLS odczyt tabeli `evaluations` (potrzebny do standardowej pracy z jednostką), więc ukrycie ocen prowadzącego przed recenzentem w trakcie oceny „w ciemno” jest zasadą pracy sztabu i regułą warstwy aplikacji, a nie pełnym zabezpieczeniem technicznym po stronie bazy. Odwrotnie — oceny recenzenta (`evaluation_reviews` i `training_reviewers`) są po stronie RLS widoczne wyłącznie dla `master_admin`, `club_admin` tego klubu oraz samego recenzenta (`reviewer_id = auth.uid()`), a zapis odbywa się wyłącznie przez serwer (`supabaseAdmin`).
