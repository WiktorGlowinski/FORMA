import {
  SESSION_PLAN_PARTS,
  type SessionPlanEditorBlock,
  type SessionPlanPart,
} from "@/lib/session-plan-types";
import type { SessionPlanPrintData } from "@/app/actions/session-plan-print";

export type PrintLayout = "forma" | "pzpn";

export const PRINT_PART_LABEL: Record<SessionPlanPart, string> = {
  wstepna: "Część wstępna",
  glowna: "Część główna",
  koncowa: "Część końcowa",
};

export function parsePrintLayout(value: unknown): PrintLayout | null {
  return value === "forma" || value === "pzpn" ? value : null;
}

export function blocksByPart(blocks: SessionPlanEditorBlock[]) {
  return SESSION_PLAN_PARTS.map((part) => ({
    part,
    label: PRINT_PART_LABEL[part],
    blocks: blocks
      .filter((block) => block.part === part)
      .sort((a, b) => a.position - b.position),
  }));
}

export function totalMinutes(blocks: SessionPlanEditorBlock[]) {
  return blocks.reduce((sum, block) => sum + (block.durationMin ?? 0), 0);
}

/** „sobota, 19 grudnia 2026” z daty RRRR-MM-DD. */
export function formatPrintDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("pl-PL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

export function formatPrintTime(data: SessionPlanPrintData) {
  const { startTime, endTime } = data.training;
  if (!startTime) return null;
  return endTime ? `${startTime.slice(0, 5)}–${endTime.slice(0, 5)}` : startTime.slice(0, 5);
}

/** Nazwa pliku PDF podpowiadana przez przeglądarkę: Konspekt_<drużyna>_<RRRR-MM-DD>. */
export function printDocumentTitle(data: SessionPlanPrintData) {
  const team = data.training.teamName.trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "_");
  return `Konspekt_${team || "Druzyna"}_${data.training.date}`;
}
