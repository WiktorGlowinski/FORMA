export const instant = false;

import { connection } from "next/server";
import { getAdminPlayersAction, getAdminTeamsAction } from "@/app/actions/admin";
import { PlayersManager } from "@/components/admin/players-manager";
import { hasValidAiConsent } from "@/lib/assistant/consent";
import { createClient } from "@/lib/supabase-server";
import { AI_CONSENT_REQUIRED } from "@/lib/ai/config";

export default async function AdminPlayersPage() {
  await connection();

  const [playersRes, teamsRes, supabase] = await Promise.all([
    getAdminPlayersAction(),
    getAdminTeamsAction(),
    createClient(),
  ]);
  const { data: { user } } = await supabase.auth.getUser();
  const { data: consentProfile } = user
    ? await supabase
        .from("profiles")
        .select("ai_consent_decision, ai_consent_version, ai_consent_at")
        .eq("id", user.id)
        .maybeSingle()
    : { data: null };

  if (!playersRes.success) {
    return (
      <div className="rounded-2xl border-2 border-destructive bg-destructive/10 p-6 text-xs font-mono text-destructive">
        {playersRes.error || "Nie udało się pobrać kartoteki zawodników."}
      </div>
    );
  }

  const teams = (teamsRes.teams || []).map((t) => ({
    id: t.id,
    name: t.name,
    is_active: t.is_active,
  }));

  const players = (playersRes.players || []).map((p: {
    id: string;
    first_name: string;
    last_name: string;
    jersey_number: number | null;
    birth_year: number;
    birth_date: string | null;
    avatar_url: string | null;
    phone: string | null;
    email: string | null;
    parent_name: string | null;
    parent_phone: string | null;
    parent_email: string | null;
    preferred_survey_recipient: string | null;
    is_active: boolean;
    current_team_id: string | null;
    teams: { id: string; name: string } | { id: string; name: string }[] | null;
  }) => ({
    id: p.id,
    first_name: p.first_name,
    last_name: p.last_name,
    jersey_number: p.jersey_number ?? null,
    birth_year: p.birth_year,
    birth_date: p.birth_date ?? null,
    avatar_url: p.avatar_url ?? null,
    phone: p.phone ?? null,
    email: p.email ?? null,
    parent_name: p.parent_name ?? null,
    parent_phone: p.parent_phone ?? null,
    parent_email: p.parent_email ?? null,
    preferred_survey_recipient: p.preferred_survey_recipient ?? null,
    is_active: Boolean(p.is_active),
    current_team_id: p.current_team_id ?? null,
    teams: Array.isArray(p.teams)
      ? (p.teams[0] ? { id: p.teams[0].id, name: p.teams[0].name } : null)
      : (p.teams ? { id: p.teams.id, name: p.teams.name } : null),
  }));

  return (
    <PlayersManager
      initialPlayers={players}
      teams={teams}
      canUseAi={hasValidAiConsent(consentProfile, AI_CONSENT_REQUIRED)}
    />
  );
}