import "server-only";

import { randomUUID } from "crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  resolveSurveyVariant,
  type SurveyVariantMode,
} from "@/lib/survey-variant";

export async function buildSurveyRows(params: {
  clubId: string;
  trainingId: string;
  teamId: string;
  trainingDate: string;
  playerIds: string[];
  expiresAt: string;
}) {
  const { clubId, trainingId, teamId, trainingDate, playerIds, expiresAt } = params;
  if (playerIds.length === 0) return [];

  const [{ data: team, error: teamError }, { data: players, error: playersError }] =
    await Promise.all([
      supabaseAdmin
        .from("teams")
        .select("survey_variant_mode")
        .eq("id", teamId)
        .eq("club_id", clubId)
        .maybeSingle(),
      supabaseAdmin
        .from("players")
        .select("id, birth_date, birth_year, preferred_survey_recipient")
        .in("id", playerIds)
        .eq("club_id", clubId),
    ]);

  if (teamError) throw teamError;
  if (playersError) throw playersError;

  const teamMode = ((team?.survey_variant_mode as SurveyVariantMode | undefined) ?? "auto");
  const playerMap = new Map((players || []).map((p) => [p.id, p]));

  return playerIds.map((pid) => {
    const player = playerMap.get(pid);
    const recipient: "player" | "parent" =
      player?.preferred_survey_recipient === "parent" ? "parent" : "player";
    const surveyVariant = player
      ? resolveSurveyVariant({
          birthDate: player.birth_date ?? null,
          birthYear: player.birth_year,
          trainingDate,
          teamMode,
        })
      : teamMode === "kids"
        ? "kids_5"
        : "standard";

    return {
      club_id: clubId,
      training_id: trainingId,
      player_id: pid,
      token: randomUUID(),
      recipient,
      survey_variant: surveyVariant,
      expires_at: expiresAt,
      is_completed: false,
    };
  });
}
