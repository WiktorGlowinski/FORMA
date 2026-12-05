"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getErrorMessage } from "@/lib/error-message";
import { canReviewTraining } from "@/lib/training-access";
import type { EvaluationScore } from "@/components/coach/data";
import type { EvaluationComparison } from "@/lib/review-types";

const VALID_SCORES = new Set<EvaluationScore>(["+", "0", "-"]);

export interface ReviewPlayer {
  id: string;
  firstName: string;
  lastName: string;
  jerseyNumber: number | null;
  avatarUrl: string | null;
  isGuest: boolean;
}

export async function startTrainingReviewAction(trainingId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Brak autoryzacji." };

    const { data: training, error: trainingError } = await supabaseAdmin
      .from("trainings")
      .select("id, club_id, team_id, lead_coach_id, status")
      .eq("id", trainingId)
      .maybeSingle();

    if (trainingError) throw trainingError;
    if (!training) return { success: false, error: "Nie znaleziono jednostki treningowej." };

    if (!(await canReviewTraining(user.id, training))) {
      return { success: false, error: "Brak uprawnień do oceny jako drugi trener." };
    }

    const { error: upsertError } = await supabaseAdmin
      .from("training_reviewers")
      .upsert(
        {
          club_id: training.club_id,
          training_id: trainingId,
          reviewer_id: user.id,
        },
        { onConflict: "training_id,reviewer_id", ignoreDuplicates: true }
      );

    if (upsertError) throw upsertError;
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udało się rozpocząć oceny.") };
  }
}

export async function getTrainingReviewDataAction(trainingId: string): Promise<{
  success: boolean;
  training?: {
    id: string;
    teamName: string;
    date: string;
    startTime: string;
    endTime: string;
    place: string;
    topic: string | null;
    trainingType: string | null;
  };
  players?: ReviewPlayer[];
  initialMarks?: Record<string, EvaluationScore>;
  initialNotes?: Record<string, string>;
  isCompleted?: boolean;
  completedAt?: string | null;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Brak autoryzacji." };

    const { data: training, error: trainingError } = await supabaseAdmin
      .from("trainings")
      .select(`
        id,
        club_id,
        team_id,
        lead_coach_id,
        status,
        date,
        start_time,
        end_time,
        location,
        topic,
        training_type,
        teams ( name )
      `)
      .eq("id", trainingId)
      .maybeSingle();

    if (trainingError) throw trainingError;
    if (!training) return { success: false, error: "Nie znaleziono jednostki treningowej." };

    if (!(await canReviewTraining(user.id, training))) {
      return { success: false, error: "Brak uprawnień do oceny jako drugi trener." };
    }

    const [evalsRes, reviewerRes, reviewsRes] = await Promise.all([
      supabaseAdmin
        .from("evaluations")
        .select(`
          player_id,
          is_guest,
          players!inner ( id, first_name, last_name, jersey_number, avatar_url )
        `)
        .eq("training_id", trainingId)
        .eq("club_id", training.club_id)
        .eq("is_present", true),
      supabaseAdmin
        .from("training_reviewers")
        .select("id, completed_at")
        .eq("training_id", trainingId)
        .eq("club_id", training.club_id)
        .eq("reviewer_id", user.id)
        .maybeSingle(),
      supabaseAdmin
        .from("evaluation_reviews")
        .select("player_id, score, comment")
        .eq("training_id", trainingId)
        .eq("club_id", training.club_id)
        .eq("reviewer_id", user.id),
    ]);

    if (evalsRes.error) throw evalsRes.error;
    if (reviewerRes.error) throw reviewerRes.error;
    if (reviewsRes.error) throw reviewsRes.error;

    const players: ReviewPlayer[] = (evalsRes.data || [])
      .map((row: {
        player_id: string;
        is_guest: boolean;
        players:
          | { id: string; first_name: string; last_name: string; jersey_number: number | null; avatar_url: string | null }
          | Array<{ id: string; first_name: string; last_name: string; jersey_number: number | null; avatar_url: string | null }>;
      }) => {
        const p = Array.isArray(row.players) ? row.players[0] : row.players;
        return {
          id: p.id,
          firstName: p.first_name,
          lastName: p.last_name,
          jerseyNumber: p.jersey_number ?? null,
          avatarUrl: p.avatar_url ?? null,
          isGuest: Boolean(row.is_guest),
        };
      })
      .sort((a, b) => {
        if (a.jerseyNumber !== null && b.jerseyNumber !== null) {
          return a.jerseyNumber - b.jerseyNumber;
        }
        if (a.jerseyNumber !== null) return -1;
        if (b.jerseyNumber !== null) return 1;
        return a.lastName.localeCompare(b.lastName, "pl");
      });

    const initialMarks: Record<string, EvaluationScore> = {};
    const initialNotes: Record<string, string> = {};
    (reviewsRes.data || []).forEach((r: { player_id: string; score: EvaluationScore; comment: string | null }) => {
      initialMarks[r.player_id] = r.score;
      if (r.comment) initialNotes[r.player_id] = r.comment;
    });

    const teamObj = Array.isArray(training.teams) ? training.teams[0] : training.teams;

    return {
      success: true,
      training: {
        id: training.id,
        teamName: teamObj?.name || "Drużyna",
        date: training.date,
        startTime: training.start_time?.slice(0, 5) || "17:30",
        endTime: training.end_time?.slice(0, 5) || "18:45",
        place: training.location || "Boisko główne",
        topic: training.topic ?? null,
        trainingType: training.training_type ?? null,
      },
      players,
      initialMarks,
      initialNotes,
      isCompleted: Boolean(reviewerRes.data?.completed_at),
      completedAt: reviewerRes.data?.completed_at ?? null,
    };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udało się pobrać danych do oceny.") };
  }
}

export async function saveReviewMarkAction(
  trainingId: string,
  playerId: string,
  score: EvaluationScore,
  comment?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!VALID_SCORES.has(score)) {
      return { success: false, error: "Nieprawidłowa ocena." };
    }
    if (comment !== undefined && (typeof comment !== "string" || comment.trim().length > 2000)) {
      return { success: false, error: "Komentarz może mieć maksymalnie 2000 znaków." };
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Brak autoryzacji." };

    const { data: training, error: trainingError } = await supabaseAdmin
      .from("trainings")
      .select("id, club_id, team_id, lead_coach_id, status")
      .eq("id", trainingId)
      .maybeSingle();

    if (trainingError) throw trainingError;
    if (!training) return { success: false, error: "Nie znaleziono jednostki treningowej." };

    if (!(await canReviewTraining(user.id, training))) {
      return { success: false, error: "Brak uprawnień do oceny tej jednostki." };
    }

    const { data: reviewerRow, error: reviewerError } = await supabaseAdmin
      .from("training_reviewers")
      .select("id, completed_at")
      .eq("training_id", trainingId)
      .eq("club_id", training.club_id)
      .eq("reviewer_id", user.id)
      .maybeSingle();

    if (reviewerError) throw reviewerError;
    if (reviewerRow?.completed_at) {
      return { success: false, error: "Ocena została zakończona i nie można jej zmienić." };
    }

    if (!reviewerRow) {
      const { error: createReviewerError } = await supabaseAdmin
        .from("training_reviewers")
        .upsert(
          {
            club_id: training.club_id,
            training_id: trainingId,
            reviewer_id: user.id,
          },
          { onConflict: "training_id,reviewer_id", ignoreDuplicates: true }
        );
      if (createReviewerError) throw createReviewerError;
    }

    const { data: attendance, error: attendanceError } = await supabaseAdmin
      .from("evaluations")
      .select("id, is_present")
      .eq("training_id", trainingId)
      .eq("club_id", training.club_id)
      .eq("player_id", playerId)
      .maybeSingle();

    if (attendanceError) throw attendanceError;
    if (!attendance?.is_present) {
      return { success: false, error: "Można ocenić tylko obecnego zawodnika." };
    }

    const { error: upsertError } = await supabaseAdmin
      .from("evaluation_reviews")
      .upsert(
        {
          club_id: training.club_id,
          training_id: trainingId,
          player_id: playerId,
          reviewer_id: user.id,
          score,
          comment: comment?.trim() ? comment.trim() : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "training_id,player_id,reviewer_id" }
      );

    if (upsertError) throw upsertError;

    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udało się zapisać oceny.") };
  }
}

export async function completeTrainingReviewAction(trainingId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Brak autoryzacji." };

    const { data: training, error: trainingError } = await supabaseAdmin
      .from("trainings")
      .select("id, club_id, team_id, lead_coach_id, status")
      .eq("id", trainingId)
      .maybeSingle();

    if (trainingError) throw trainingError;
    if (!training) return { success: false, error: "Nie znaleziono jednostki treningowej." };

    if (!(await canReviewTraining(user.id, training))) {
      return { success: false, error: "Brak uprawnień do zakończenia oceny." };
    }

    const [{ data: presentEvals, error: evalError }, { data: reviews, error: reviewError }] =
      await Promise.all([
        supabaseAdmin
          .from("evaluations")
          .select("player_id")
          .eq("training_id", trainingId)
          .eq("club_id", training.club_id)
          .eq("is_present", true),
        supabaseAdmin
          .from("evaluation_reviews")
          .select("player_id")
          .eq("training_id", trainingId)
          .eq("club_id", training.club_id)
          .eq("reviewer_id", user.id),
      ]);

    if (evalError) throw evalError;
    if (reviewError) throw reviewError;

    const presentIds = (presentEvals || []).map((e) => e.player_id);
    if (presentIds.length === 0) {
      return { success: false, error: "Brak obecnych zawodników do oceny." };
    }

    const reviewedIds = new Set((reviews || []).map((r) => r.player_id));
    const missingCount = presentIds.filter((pid) => !reviewedIds.has(pid)).length;
    if (missingCount > 0) {
      return {
        success: false,
        error: `Oceń wszystkich obecnych zawodników przed zakończeniem (pozostało: ${missingCount}).`,
      };
    }

    const { data: existingReviewer, error: existingReviewerError } = await supabaseAdmin
      .from("training_reviewers")
      .select("id, completed_at")
      .eq("training_id", trainingId)
      .eq("club_id", training.club_id)
      .eq("reviewer_id", user.id)
      .maybeSingle();

    if (existingReviewerError) throw existingReviewerError;
    if (existingReviewer?.completed_at) {
      return { success: false, error: "Ocena została zakończona i nie można jej zmienić." };
    }

    const now = new Date().toISOString();
    const { error: updateError } = await supabaseAdmin
      .from("training_reviewers")
      .upsert(
        {
          club_id: training.club_id,
          training_id: trainingId,
          reviewer_id: user.id,
          completed_at: now,
        },
        { onConflict: "training_id,reviewer_id" }
      );

    if (updateError) throw updateError;

    revalidatePath("/trener");
    revalidatePath(`/trener/${trainingId}`);
    revalidatePath(`/trener/${trainingId}/porownanie`);

    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udało się zakończyć oceny.") };
  }
}

export async function getEvaluationComparisonAction(trainingId: string): Promise<{
  success: boolean;
  data?: EvaluationComparison;
  training?: {
    teamName: string;
    date: string;
    topic: string | null;
    trainingType: string | null;
  };
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Brak autoryzacji." };

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("club_id, role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile || profile.is_active === false) {
      return { success: false, error: "Brak aktywnego profilu." };
    }

    const { data: training, error: trainingError } = await supabaseAdmin
      .from("trainings")
      .select(`
        id,
        club_id,
        team_id,
        lead_coach_id,
        date,
        topic,
        training_type,
        evaluation_status,
        teams ( name )
      `)
      .eq("id", trainingId)
      .maybeSingle();

    if (trainingError) throw trainingError;
    if (!training) return { success: false, error: "Nie znaleziono jednostki treningowej." };

    if (profile.role !== "master_admin" && profile.club_id !== training.club_id) {
      return { success: false, error: "Brak dostępu do tej jednostki." };
    }

    const { data: reviewers, error: reviewersError } = await supabaseAdmin
      .from("training_reviewers")
      .select("reviewer_id, completed_at, created_at")
      .eq("training_id", trainingId)
      .eq("club_id", training.club_id)
      .order("created_at", { ascending: true });

    if (reviewersError) throw reviewersError;

    const completedReviewers = (reviewers || []).filter((r) => Boolean(r.completed_at));
    const userReviewer = (reviewers || []).find((r) => r.reviewer_id === user.id);

    const isPrimary = training.lead_coach_id === user.id;
    const isStaff =
      profile.role === "master_admin" ||
      profile.role === "club_admin" ||
      profile.role === "coordinator";

    if (!isPrimary && !userReviewer && !isStaff) {
      return { success: false, error: "Brak uprawnień do podglądu porównania ocen." };
    }

    if (userReviewer && !userReviewer.completed_at) {
      return {
        success: false,
        error: "Porównanie będzie dostępne po zakończeniu Twojej oceny.",
      };
    }

    if (training.evaluation_status !== "completed" || completedReviewers.length === 0) {
      return {
        success: false,
        error: "Porównanie będzie dostępne, gdy obaj trenerzy zakończą ocenę.",
      };
    }

    const targetReviewer = userReviewer?.completed_at
      ? userReviewer
      : completedReviewers[0];

    const [{ data: primaryEvals, error: primaryError }, { data: reviewEvals, error: reviewError }] =
      await Promise.all([
        supabaseAdmin
          .from("evaluations")
          .select(`
            player_id,
            evaluator_id,
            score,
            comment,
            players!inner ( id, first_name, last_name )
          `)
          .eq("training_id", trainingId)
          .eq("club_id", training.club_id)
          .eq("is_present", true)
          .not("score", "is", null),
        supabaseAdmin
          .from("evaluation_reviews")
          .select("player_id, score, comment")
          .eq("training_id", trainingId)
          .eq("club_id", training.club_id)
          .eq("reviewer_id", targetReviewer.reviewer_id),
      ]);

    if (primaryError) throw primaryError;
    if (reviewError) throw reviewError;

    const primaryCoachId =
      training.lead_coach_id ||
      primaryEvals?.[0]?.evaluator_id ||
      "";

    const coachIds = [primaryCoachId, targetReviewer.reviewer_id].filter(Boolean);
    const { data: coachProfiles, error: coachProfilesError } = coachIds.length > 0
      ? await supabaseAdmin
          .from("profiles")
          .select("id, full_name")
          .in("id", coachIds)
          .eq("club_id", training.club_id)
      : { data: [], error: null };

    if (coachProfilesError) throw coachProfilesError;

    const nameById = new Map((coachProfiles || []).map((c) => [c.id, c.full_name]));
    const reviewByPlayer = new Map(
      (reviewEvals || []).map((r) => [r.player_id, r])
    );

    const rows: EvaluationComparison["rows"] = [];
    for (const ev of primaryEvals || []) {
      const review = reviewByPlayer.get(ev.player_id);
      if (!review || !ev.score) continue;

      const primaryScore = ev.score as EvaluationScore;
      const reviewScore = review.score as EvaluationScore;
      let level: "same" | "minor" | "major" = "minor";
      if (primaryScore === reviewScore) {
        level = "same";
      } else if (
        (primaryScore === "+" && reviewScore === "-") ||
        (primaryScore === "-" && reviewScore === "+")
      ) {
        level = "major";
      }

      const p = Array.isArray(ev.players) ? ev.players[0] : ev.players;
      rows.push({
        playerId: ev.player_id,
        playerName: `${p.first_name} ${p.last_name}`,
        primaryScore,
        reviewScore,
        level,
        primaryComment: ev.comment ?? null,
        reviewComment: review.comment ?? null,
      });
    }

    const levelOrder = { major: 0, minor: 1, same: 2 };
    rows.sort((a, b) => {
      const diff = levelOrder[a.level] - levelOrder[b.level];
      return diff !== 0 ? diff : a.playerName.localeCompare(b.playerName, "pl");
    });

    const sameCount = rows.filter((r) => r.level === "same").length;
    const majorDisagreements = rows.filter((r) => r.level === "major").length;
    const agreementPercent =
      rows.length > 0 ? Math.round((sameCount / rows.length) * 100) : 0;

    const teamObj = Array.isArray(training.teams) ? training.teams[0] : training.teams;

    return {
      success: true,
      training: {
        teamName: teamObj?.name || "Drużyna",
        date: training.date,
        topic: training.topic ?? null,
        trainingType: training.training_type ?? null,
      },
      data: {
        trainingId,
        primaryCoach: {
          id: primaryCoachId,
          name: nameById.get(primaryCoachId) || "Trener prowadzący",
        },
        reviewer: {
          id: targetReviewer.reviewer_id,
          name: nameById.get(targetReviewer.reviewer_id) || "Drugi trener",
        },
        agreementPercent,
        majorDisagreements,
        rows,
      },
    };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err, "Nie udało się pobrać porównania ocen.") };
  }
}
