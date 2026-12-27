import type { DrillDiagram } from "@/lib/drill-diagram/types";

export const SESSION_PLAN_PARTS = ["wstepna", "glowna", "koncowa"] as const;

export type SessionPlanPart = (typeof SESSION_PLAN_PARTS)[number];
export type SessionPlanStatus = "draft" | "ready";
export type TrainingProgramProfile = "standard" | "pzpn";
export type SessionPlanOutcome = "yes" | "partly" | "no";
export type TrainingId = string;
export type SessionPlanId = string;
export type ExerciseId = string;
export type SessionPlanTemplateId = string;
export type TrainingCycleId = string;
export type TrainingCycleWeekId = string;
/** "none" — trening nie ma jeszcze konspektu. */
export type TrainingSessionPlanStatus = SessionPlanStatus | "none";
export type TrainingSessionPlanStatuses = Record<TrainingId, TrainingSessionPlanStatus>;

export interface CoachSessionPlanListItem {
  planId: SessionPlanId;
  trainingId: TrainingId;
  trainingDate: string;
  startTime: string | null;
  endTime: string | null;
  trainingStatus: string;
  teamId: string;
  teamName: string;
  ageGroup: string | null;
  topic: string | null;
  goal: string | null;
  status: SessionPlanStatus;
  blockCount: number;
  updatedAt: string;
}

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; missingFields?: string[] };

export interface SessionPlanBlockInput {
  part: SessionPlanPart;
  position: number;
  exerciseId: ExerciseId | null;
  title: string;
  durationMin: number | null;
  description: string | null;
  organization: string | null;
  coachingPoints: string | null;
  imagePath?: string | null;
  diagram?: DrillDiagram | null;
}

export interface EquipmentItem {
  name: string;
  qty: number | null;
}

export interface SaveSessionPlanInput {
  trainingId: TrainingId;
  goal: string | null;
  equipment: string | null;
  notes: string | null;
  gameObjective?: string | null;
  gamePrinciples?: string | null;
  actions?: string | null;
  sessionNumber?: number | null;
  playerCount?: number | null;
  equipmentItems?: EquipmentItem[];
  blocks: SessionPlanBlockInput[];
}

export interface ImportSessionPlanDraft {
  goal: string | null;
  equipment: string | null;
  notes: string | null;
  gameObjective?: string | null;
  gamePrinciples?: string | null;
  actions?: string | null;
  sessionNumber?: number | null;
  playerCount?: number | null;
  equipmentItems?: EquipmentItem[];
  blocks: SessionPlanBlockInput[];
  saveExercisesToLibrary?: boolean;
}

export interface SavedSessionPlan {
  id: SessionPlanId;
  status: SessionPlanStatus;
  readyAt: string | null;
  missingFields?: string[];
}

export interface SessionPlanEditorBlock extends SessionPlanBlockInput {
  id: string;
  imagePath?: string | null;
  imageUrl?: string | null;
  diagram?: DrillDiagram | null;
}

export interface SessionPlanEditorData {
  canEdit: boolean;
  programProfile?: TrainingProgramProfile;
  training: {
    id: TrainingId;
    date: string;
    startTime: string | null;
    endTime: string | null;
    teamName: string;
    ageGroup: string | null;
    topic: string | null;
    mainGoal: string | null;
    activePlayerCount?: number | null;
    assistantCoachName?: string | null;
  };
  plan: {
    id?: SessionPlanId | null;
    goal: string | null;
    equipment: string | null;
    notes: string | null;
    gameObjective?: string | null;
    gamePrinciples?: string | null;
    actions?: string | null;
    sessionNumber?: number | null;
    playerCount?: number | null;
    equipmentItems?: EquipmentItem[];
    status: SessionPlanStatus;
    blocks: SessionPlanEditorBlock[];
  };
  summary: SessionPlanSummary | null;
}

export interface SessionPlanSummary {
  evaluatedCount: number;
  presentCount: number;
  plannedRpe: number | null;
  averageRpe: number | null;
  goalOutcome: SessionPlanOutcome | null;
}

export interface SavedSessionPlanOutcome {
  planId: SessionPlanId;
}

export interface SessionPlanOutcomeRecord {
  planId: SessionPlanId;
  outcome: SessionPlanOutcome | null;
  note: string | null;
}

export interface ArchivedExercise {
  id: ExerciseId;
}

export interface TrainingSettings {
  programProfile: TrainingProgramProfile;
  sessionPlansEnabled: boolean;
  cyclePlansEnabled: boolean;
  aiPlanBuilderEnabled: boolean;
  kidsSurveyTopicEnabled: boolean;
  minGameShareKids: number;
  minFinalGameMinutes: number;
}

export type UpdateTrainingSettingsInput = Partial<TrainingSettings>;

export interface ExerciseFilters {
  search?: string;
  theme?: string;
  ageGroup?: string;
}

export interface Exercise {
  id: ExerciseId;
  title: string;
  description: string | null;
  organization: string | null;
  coachingPoints: string | null;
  equipment: string | null;
  defaultDurationMin: number | null;
  ageGroups: string[];
  themes: string[];
  visibility: "club" | "private";
  authorId: string | null;
  imagePath?: string | null;
  imageUrl?: string | null;
  diagram?: DrillDiagram | null;
}

export interface SaveExerciseInput {
  id?: ExerciseId;
  title: string;
  description?: string | null;
  organization?: string | null;
  coachingPoints?: string | null;
  equipment?: string | null;
  defaultDurationMin?: number | null;
  ageGroups?: string[];
  themes?: string[];
  visibility?: "club" | "private";
  imagePath?: string | null;
  diagram?: DrillDiagram | null;
}

export interface SessionPlanTemplate {
  id: SessionPlanTemplateId;
  name: string;
  goal: string | null;
  equipment: string | null;
  notes: string | null;
  gameObjective?: string | null;
  gamePrinciples?: string | null;
  actions?: string | null;
  sessionNumber?: number | null;
  playerCount?: number | null;
  equipmentItems?: EquipmentItem[];
  createdAt: string;
  blockCount: number;
}

export interface SavedSessionPlanTemplate {
  id: SessionPlanTemplateId;
  name: string;
}

export interface DocumentationReadinessRange {
  from: string;
  to: string;
}

export interface DocumentationReadinessItem {
  trainingId: string;
  date: string;
  teamName: string;
  coachName: string | null;
  status: "brak" | "szkic";
}

export interface DocumentationReadiness {
  from: string;
  to: string;
  total: number;
  items: DocumentationReadinessItem[];
}

export interface TrainingCycle {
  id: TrainingCycleId;
  teamId: string;
  name: string;
  startsOn: string;
  endsOn: string;
  goals: string | null;
}

export interface TrainingCycleWeek {
  id: TrainingCycleWeekId;
  cycleId: TrainingCycleId;
  weekStart: string;
  theme: string;
}

export interface TrainingCycleWithWeeks extends TrainingCycle {
  weeks: TrainingCycleWeek[];
}

export interface SaveTrainingCycleInput {
  id?: TrainingCycleId;
  teamId: string;
  name: string;
  startsOn: string;
  endsOn: string;
  goals?: string | null;
}

export interface SaveTrainingCycleWeekInput {
  cycleId: TrainingCycleId;
  weekStart: string;
  theme: string;
}
