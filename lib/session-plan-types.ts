export const SESSION_PLAN_PARTS = ["wstepna", "glowna", "koncowa"] as const;

export type SessionPlanPart = (typeof SESSION_PLAN_PARTS)[number];
export type SessionPlanStatus = "draft" | "ready";
export type TrainingProgramProfile = "standard" | "pzpn";

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; missingFields?: string[] };

export interface SessionPlanBlockInput {
  part: SessionPlanPart;
  position: number;
  exerciseId: string | null;
  title: string;
  durationMin: number | null;
  description: string | null;
  organization: string | null;
  coachingPoints: string | null;
}

export interface SaveSessionPlanInput {
  trainingId: string;
  goal: string | null;
  equipment: string | null;
  notes: string | null;
  blocks: SessionPlanBlockInput[];
}

export interface SavedSessionPlan {
  id: string;
  status: SessionPlanStatus;
  readyAt: string | null;
  missingFields?: string[];
}

export interface SessionPlanEditorBlock extends SessionPlanBlockInput {
  id: string;
}

export interface SessionPlanEditorData {
  canEdit: boolean;
  training: {
    id: string;
    date: string;
    startTime: string | null;
    endTime: string | null;
    teamName: string;
    ageGroup: string | null;
    topic: string | null;
    mainGoal: string | null;
  };
  plan: {
    goal: string | null;
    equipment: string | null;
    notes: string | null;
    status: SessionPlanStatus;
    blocks: SessionPlanEditorBlock[];
  };
}
