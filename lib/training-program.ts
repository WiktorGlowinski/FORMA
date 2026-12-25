import {
  SESSION_PLAN_PARTS,
  type EquipmentItem,
  type SessionPlanBlockInput,
  type TrainingProgramProfile,
} from "@/lib/session-plan-types";

interface ReadinessPlan {
  goal: string | null;
  equipment: string | null;
  gameObjective?: string | null;
  actions?: string | null;
  equipmentItems?: EquipmentItem[];
  blocks: Array<Pick<SessionPlanBlockInput, "part" | "durationMin">>;
}

export function getRequiredFields(profile: TrainingProgramProfile): string[] {
  if (profile === "pzpn") {
    return [
      "cel",
      "cel gry",
      "działania",
      "blok w każdej części",
      "czas każdego bloku",
      "sprzęt",
    ];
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

  if (!plan.gameObjective?.trim()) missingFields.push("cel gry");
  if (!plan.actions?.trim()) missingFields.push("działania");

  for (const part of SESSION_PLAN_PARTS) {
    if (!plan.blocks.some((block) => block.part === part)) {
      missingFields.push(`blok: ${part}`);
    }
  }
  if (plan.blocks.some((block) => block.durationMin === null)) {
    missingFields.push("czas każdego bloku");
  }

  const hasEquipmentText = Boolean(plan.equipment?.trim());
  const hasEquipmentItems = (plan.equipmentItems?.length ?? 0) > 0;
  if (!hasEquipmentText && !hasEquipmentItems) missingFields.push("sprzęt");

  return missingFields;
}
