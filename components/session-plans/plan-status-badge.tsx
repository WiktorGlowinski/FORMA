import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TrainingSessionPlanStatus } from "@/lib/session-plan-types";

const BADGE: Record<TrainingSessionPlanStatus, { label: string; className: string }> = {
  none: {
    label: "Konspekt: brak",
    className: "border-foreground/15 text-muted-foreground",
  },
  draft: {
    label: "Szkic",
    className: "border-zero/40 bg-zero/10 text-zero",
  },
  ready: {
    label: "Gotowy",
    className: "border-plus/50 bg-plus/10 text-plus",
  },
};

/** Znacznik stanu konspektu na karcie treningu; klik otwiera edytor. */
export function PlanStatusBadge({
  trainingId,
  status,
}: {
  trainingId: string;
  status: TrainingSessionPlanStatus;
}) {
  const badge = BADGE[status];
  const label = status === "none" ? badge.label : `Konspekt: ${badge.label}`;

  return (
    <Link
      href={`/trener/${trainingId}/konspekt`}
      aria-label={label}
      className={cn(
        "inline-flex min-h-10 items-center sm:min-h-8 gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wide transition-colors hover:border-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        badge.className
      )}
    >
      <ClipboardList className="size-3" aria-hidden />
      <span>{badge.label}</span>
    </Link>
  );
}
