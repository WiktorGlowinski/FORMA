import { supabaseAdmin } from "@/lib/supabase-admin";

export interface TrainingAccessTarget {
  club_id: string;
  team_id: string;
  lead_coach_id: string | null;
  status?: string | null;
}

export const COORDINATOR_READ_ONLY_EVALUATION_ERROR =
  "Koordynator ma dostęp tylko do podglądu ocen.";

export async function isCoordinatorUser(userId: string): Promise<boolean> {
  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;
  return profile?.role === "coordinator";
}

async function checkTrainingManagement(
  userId: string,
  training: TrainingAccessTarget,
  options: { allowCoordinator: boolean }
): Promise<boolean> {
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("club_id, role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile || profile.is_active === false) return false;
  if (profile.role === "master_admin") return true;
  if (profile.club_id !== training.club_id) return false;
  if (profile.role === "coordinator") return options.allowCoordinator;
  if (profile.role === "club_admin") return true;
  if (training.lead_coach_id === userId) return true;
  if (training.lead_coach_id !== null) return false;

  const { data: assignment, error: assignmentError } = await supabaseAdmin
    .from("team_coaches")
    .select("id")
    .eq("team_id", training.team_id)
    .eq("coach_id", userId)
    .is("revoked_at", null)
    .maybeSingle();

  if (assignmentError) throw assignmentError;
  return Boolean(assignment);
}

export async function canManageTraining(
  userId: string,
  training: TrainingAccessTarget
): Promise<boolean> {
  return checkTrainingManagement(userId, training, { allowCoordinator: true });
}

export async function canEditTrainingEvaluations(
  userId: string,
  training: TrainingAccessTarget
): Promise<boolean> {
  return checkTrainingManagement(userId, training, { allowCoordinator: false });
}

export async function canAccessTraining(
  userId: string,
  training: TrainingAccessTarget
): Promise<boolean> {
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("club_id, role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile || profile.is_active === false) return false;
  if (profile.role === "master_admin") return true;
  if (profile.club_id !== training.club_id) return false;
  if (profile.role === "club_admin" || profile.role === "coordinator") return true;
  if (training.lead_coach_id === userId) return true;

  const { data: assignment, error: assignmentError } = await supabaseAdmin
    .from("team_coaches")
    .select("id")
    .eq("team_id", training.team_id)
    .eq("coach_id", userId)
    .is("revoked_at", null)
    .maybeSingle();

  if (assignmentError) throw assignmentError;
  return Boolean(assignment);
}

export async function canReviewTraining(
  userId: string,
  training: TrainingAccessTarget
): Promise<boolean> {
  if (training.status === "cancelled") return false;
  if (training.lead_coach_id === userId) return false;

  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("club_id, role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile || profile.is_active === false) return false;
  if (profile.club_id !== training.club_id) return false;

  if (profile.role === "club_admin") {
    return true;
  }
  if (profile.role !== "coach") {
    return false;
  }

  const { data: assignment, error: assignmentError } = await supabaseAdmin
    .from("team_coaches")
    .select("id")
    .eq("team_id", training.team_id)
    .eq("coach_id", userId)
    .is("revoked_at", null)
    .maybeSingle();

  if (assignmentError) throw assignmentError;
  return Boolean(assignment);
}
