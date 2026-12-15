import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ACCOUNTS, PASSWORD, SEED, type StaffRole } from "./accounts";

/**
 * Bezpośredni dostęp do LOKALNEJ bazy w testach:
 *  - admin()      — klient service_role (omija RLS) do przygotowania i sprzątania danych,
 *  - signedIn()   — klient zalogowany jako konto testowe (RLS działa jak w aplikacji),
 *                   do testów „czy baza sama odmówi”, niezależnie od kodu aplikacji.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+/.test(url)) {
  throw new Error(`helpers/db.ts działa tylko na lokalnej bazie, a NEXT_PUBLIC_SUPABASE_URL="${url}"`);
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } } as const;

let adminClient: SupabaseClient | null = null;
export function admin(): SupabaseClient {
  adminClient ??= createClient(url, serviceKey, noSession);
  return adminClient;
}

export async function signedIn(role: StaffRole): Promise<SupabaseClient> {
  const client = createClient(url, anonKey, noSession);
  const { error } = await client.auth.signInWithPassword({ email: ACCOUNTS[role].email, password: PASSWORD });
  if (error) throw new Error(`Logowanie ${role} nie powiodło się: ${error.message}`);
  return client;
}

/** ID konta testowego (konta mają losowe ID nadawane przy `npm run db:test`). */
export async function userId(role: StaffRole): Promise<string> {
  const { data, error } = await admin().from("profiles").select("id").eq("email", ACCOUNTS[role].email).single();
  if (error) throw new Error(`Brak profilu ${role}: ${error.message}`);
  return data.id as string;
}

export async function playersOf(teamId: string): Promise<string[]> {
  const { data, error } = await admin()
    .from("players")
    .select("id")
    .eq("current_team_id", teamId)
    .eq("is_active", true)
    .order("last_name");
  if (error) throw error;
  return (data ?? []).map((p) => p.id as string);
}

/** Usuwa oceny, drugie oceny i status recenzji z treningu — test zaczyna od czystej karty. */
export async function resetTraining(trainingId: string): Promise<void> {
  const db = admin();
  for (const table of ["evaluation_reviews", "evaluations"]) {
    const { error } = await db.from(table).delete().eq("training_id", trainingId);
    if (error) throw new Error(`Czyszczenie ${table}: ${error.message}`);
  }
  const { error } = await db.from("training_reviewers").update({ completed_at: null }).eq("training_id", trainingId);
  if (error) throw new Error(`Czyszczenie training_reviewers: ${error.message}`);
}

export { SEED };
