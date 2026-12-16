-- widok sprawdza RLS jako zalogowany użytkownik, a nie jako właściciel
ALTER VIEW public.v_player_analytics SET (security_invoker = true);
-- nikt niezalogowany nie ma do niego dostępu
REVOKE ALL ON public.v_player_analytics FROM anon;