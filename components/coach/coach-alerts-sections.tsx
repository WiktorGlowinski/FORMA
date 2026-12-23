"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ChevronDown } from "lucide-react";
import type { CoachAlertItem } from "@/app/actions/coach";
import { CoachAlertIcon } from "@/components/coach/coach-alert-icon";
import { cn } from "@/lib/utils";

interface CoachAlertsSectionsProps {
  alerts: CoachAlertItem[];
  className?: string;
}

/**
 * Sekcje sygnałów zespołu ("Zawodnicy wymagający uwagi" i "Na wyróżnienie")
 * współdzielone między widokiem kadry i listą jednostek treningowych trenera.
 */
export function CoachAlertsSections({ alerts, className }: CoachAlertsSectionsProps) {
  const [attentionExpanded, setAttentionExpanded] = useState(false);
  const [positiveExpanded, setPositiveExpanded] = useState(false);

  const attentionAlerts = alerts.filter((alert) => alert.severity !== "positive");
  const positiveAlerts = alerts.filter((alert) => alert.severity === "positive");

  if (attentionAlerts.length === 0 && positiveAlerts.length === 0) {
    return null;
  }

  return (
    <div className={cn("space-y-6", className)}>
      {attentionAlerts.length > 0 && (
        <section className="rounded-2xl border-2 border-amber-500/40 bg-[color-mix(in_oklch,var(--card)_94%,var(--bib))] p-4 shadow-sm">
          <h2 className={cn(attentionExpanded && "border-b border-amber-500/20 pb-2.5")}>
            <button
              type="button"
              onClick={() => setAttentionExpanded((expanded) => !expanded)}
              aria-expanded={attentionExpanded}
              aria-controls="team-attention-alerts"
              className="flex min-h-10 w-full items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <AlertCircle className="size-4 text-amber-600" />
              <span className="flex-1 font-heading text-xs font-bold uppercase tracking-wider">
                Zawodnicy wymagający uwagi ({attentionAlerts.length})
              </span>
              <ChevronDown className={cn("size-4 shrink-0 transition-transform", attentionExpanded && "rotate-180")} />
            </button>
          </h2>
          <div id="team-attention-alerts" hidden={!attentionExpanded} className="mt-3">
            <div className="flex flex-wrap gap-2">
              {attentionAlerts.map((alert) => (
                <Link
                  key={`${alert.playerId}-${alert.type}`}
                  href={`/trener/zawodnicy/${alert.playerId}`}
                  className={cn(
                    "max-w-full rounded-xl border px-3 py-2 transition-colors hover:border-foreground/50",
                    alert.severity === "danger"
                      ? "border-rose-500/30 bg-rose-500/10"
                      : "border-amber-500/30 bg-amber-500/10"
                  )}
                >
                  <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                    <CoachAlertIcon type={alert.type} />
                    <span>
                      {alert.jerseyNumber ? `#${alert.jerseyNumber} ` : ""}
                      {alert.playerName}
                    </span>
                    <span className="rounded bg-background/70 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                      {alert.badgeText}
                    </span>
                  </span>
                  <span className="mt-1 block text-[11px] leading-snug text-muted-foreground">
                    {alert.description}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
      {positiveAlerts.length > 0 && (
        <section className="rounded-2xl border-2 border-emerald-500/40 bg-[color-mix(in_oklch,var(--card)_94%,var(--pitch))] p-4 shadow-sm">
          <h2 className={cn(positiveExpanded && "border-b border-emerald-500/20 pb-2.5")}>
            <button
              type="button"
              onClick={() => setPositiveExpanded((expanded) => !expanded)}
              aria-expanded={positiveExpanded}
              aria-controls="team-positive-alerts"
              className="flex min-h-10 w-full items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex-1 font-heading text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                Na wyróżnienie ({positiveAlerts.length})
              </span>
              <ChevronDown className={cn("size-4 shrink-0 text-emerald-700 transition-transform dark:text-emerald-300", positiveExpanded && "rotate-180")} />
            </button>
          </h2>
          <div id="team-positive-alerts" hidden={!positiveExpanded} className="mt-3">
            <div className="flex flex-wrap gap-2">
              {positiveAlerts.map((alert) => (
                <Link
                  key={`${alert.playerId}-${alert.type}`}
                  href={`/trener/zawodnicy/${alert.playerId}`}
                  className="max-w-full rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 transition-colors hover:border-emerald-500/60"
                >
                  <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                    <CoachAlertIcon type={alert.type} className="text-emerald-700 dark:text-emerald-300" />
                    <span>
                      {alert.jerseyNumber ? `#${alert.jerseyNumber} ` : ""}
                      {alert.playerName}
                    </span>
                    <span className="rounded bg-background/70 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                      {alert.badgeText}
                    </span>
                  </span>
                  <span className="mt-1 block text-[11px] leading-snug text-muted-foreground">
                    {alert.description}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
