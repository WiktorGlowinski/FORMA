# FORMA: instrukcje dla GitHub Copilot

Pełne zasady pracy w tym repo są w pliku [`AGENTS.md`](../AGENTS.md) w katalogu głównym. Stosuj je zawsze. Najważniejsze w skrócie:

- Bez `any`: `unknown` z zawężaniem typu, `getErrorMessage` dla błędów.
- Komponenty serwerowe czytające sesję, czas lub losowość: najpierw `await connection()` (z `next/server`).
- Server Actions: `getUser()` → profil i rola → uprawnienia do obiektu → walidacja → zapytanie z filtrem `club_id`. Zwracaj `{ success, error }` po polsku.
- Nie zmieniaj `supabase` ↔ `supabaseAdmin` w istniejących funkcjach. `supabaseAdmin` tylko na serwerze, po sprawdzeniu uprawnień.
- Nie edytuj, nie przenoś i nie usuwaj istniejących migracji. Zmiana bazy to nowa migracja.
- Styl FORMY: tokeny z `app/globals.css`, `border-2`, twarde cienie, `font-heading` wielkimi literami. Bez rozmytych cieni, glassmorphismu i nowych kolorów.
- Po pracy uruchom `npm run lint` i `npx tsc --noEmit`. Commity tylko na prośbę, w formacie Conventional Commits po polsku.
