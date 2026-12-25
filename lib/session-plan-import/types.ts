import type { EquipmentItem, SessionPlanPart } from "@/lib/session-plan-types";

export const IMPORT_LIMITS = {
  maxBlocks: 30,
  minDurationMin: 1,
  maxDurationMin: 120,
  maxTitleLength: 120,
  maxGoalLength: 500,
  maxDescriptionLength: 2000,
  maxOrganizationLength: 1000,
  maxCoachingPointsLength: 1000,
  maxEquipmentOtherLength: 500,
  maxNotesLength: 2000,
  maxEquipmentItems: 20,
  maxEquipmentNameLength: 60,
  maxEquipmentQty: 999,
  minSessionNumber: 1,
  maxSessionNumber: 999,
  minPlayerCount: 1,
  maxPlayerCount: 60,
} as const;

export type ImportConfidence = "sure" | "guess";

/** Tylko po stronie klienta (nigdy nie wysyłane bezpośrednio do Server Action). */
export interface ImportedImage {
  blob: Blob;
  name: string;
}

export interface ImportedBlock {
  part: SessionPlanPart;
  title: string;
  durationMin: number | null;
  description: string | null;
  organization: string | null;
  coachingPoints: string | null;
  image: ImportedImage | null;
  confidence: Partial<Record<keyof ImportedBlock, ImportConfidence>>;
}

export interface ImportedSessionPlan {
  topic: string | null;
  goal: string | null;
  gameObjective: string | null;
  gamePrinciples: string | null;
  actions: string | null;
  sessionNumber: number | null;
  playerCount: number | null;
  ageGroup: string | null;
  equipmentItems: EquipmentItem[];
  equipmentOther: string | null;
  notes: string | null;
  blocks: ImportedBlock[];
  unassignedText: string;
  warnings: string[];
}
