import {
  SESSION_PLAN_PARTS,
  type SessionPlanBlockInput,
  type TrainingProgramProfile,
} from "@/lib/session-plan-types";

interface ReadinessPlan {
  goal: string | null;
  equipment: string | null;
  blocks: Array<Pick<SessionPlanBlockInput, "part" | "durationMin">>;
}

export function getRequiredFields(profile: TrainingProgramProfile): string[] {
  if (profile === "pzpn") {
    return ["cel", "blok w każdej części", "czas każdego bloku", "sprzęt"];
  }
  return ["cel", "co najmniej jeden blok"];
}

export function validatePlanForReady(
  plan: ReadinessPlan,
  profile: TrainingProgramProfile
): string[] {
  const missingFields: string[] = [];

  if (!plan.goal?.trim()) missingFields.push("cel");

  if (profile === "standard") {
    if (plan.blocks.length === 0) missingFields.push("co najmniej jeden blok");
    return missingFields;
  }

  for (const part of SESSION_PLAN_PARTS) {
    if (!plan.blocks.some((block) => block.part === part)) {
      missingFields.push(`blok: ${part}`);
    }
  }
  if (plan.blocks.some((block) => block.durationMin === null)) {
    missingFields.push("czas każdego bloku");
  }
  if (!plan.equipment?.trim()) missingFields.push("sprzęt");

  return missingFields;
}
