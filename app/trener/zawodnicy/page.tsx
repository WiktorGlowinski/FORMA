"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Phone, ChevronRight, ChevronDown, Users, Loader2, AlertCircle } from "lucide-react";
import { getCoachRosterAction, type CoachPlayerItem } from "@/app/actions/players";
import { getCoachAlertsAction, type CoachAlertItem } from "@/app/actions/coach";
import { CoachAlertIcon } from "@/components/coach/coach-alert-icon";
import { BackLink } from "@/components/ui/back-link";
import { cn } from "@/lib/utils";

export default function CoachRosterPage() {
  const [roster, setRoster] = useState<CoachPlayerItem[]>([]);
  const [alerts, setAlerts] = useState<CoachAlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attentionExpanded, setAttentionExpanded] = useState(false);
  const [positiveExpanded, setPositiveExpanded] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const [res, alertsRes] = await Promise.all([
        getCoachRosterAction(),
        getCoachAlertsAction(),
      ]);
      if (!res.success) {
        setError(res.error || "Nie udało się załadować kadry.");
      } else {
        setRoster(res.roster || []);
      }
      if (!alertsRes.success) {
        setError(alertsRes.error || "Nie udało się pobrać sygnałów o zawodnikach.");
      } else {
        setAlerts(alertsRes.alerts || []);
      }
      setLoading(false);
    }
    load();
  }, []);

  const attentionAlerts = alerts.filter((alert) => alert.severity !== "positive");
  const positiveAlerts = alerts.filter((alert) => alert.severity === "positive");
  const alertsByPlayerId = new Map<string, CoachAlertItem[]>();
  alerts.forEach((alert) => {
    const playerAlerts = alertsByPlayerId.get(alert.playerId) || [];
    playerAlerts.push(alert);
    alertsByPlayerId.set(alert.playerId, playerAlerts);
  });
  const rosterByTeam = roster.reduce<Map<string, CoachPlayerItem[]>>((groups, player) => {
    const teamPlayers = groups.get(player.teamName) || [];
    teamPlayers.push(player);
    groups.set(player.teamName, teamPlayers);
    return groups;
  }, new Map());

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl py-20 text-center">
        <Loader2 className="mx-auto size-8 animate-spin text-primary" />
        <p className="mt-3 font-mono text-xs uppercase tracking-wider text-muted-foreground">
          Wczytywanie kadry zawodniczej...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border-2 border-destructive bg-destructive/10 p-6 text-center">
        <p className="font-heading text-lg uppercase text-destructive">{error}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      <div>
        <BackLink href="/trener" className="mb-2">
          Do jednostek treningowych
        </BackLink>
        <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">
          Panel szkoleniowy
        </p>
        <h1 className="font-heading text-4xl uppercase tracking-tight">
          Kadra Zawodnicza ({roster.length})
        </h1>
        <p className="mt-2 text-xs text-muted-foreground sm:text-sm">
          Wybierz zawodnika, aby prześledzić jego historię ocen, absencje oraz samoocenę z ankiet.
        </p>
      </div>

      {attentionAlerts.length > 0 && (
        <section className="rounded-2xl border-2 border-amber-500/30 bg-amber-500/5 p-4">
          <h2 className="border-b border-amber-500/20 pb-2.5">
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
        <section className="rounded-2xl border-2 border-emerald-500/30 bg-emerald-500/5 p-4">
          <h2 className="border-b border-emerald-500/20 pb-2.5">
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

      <div className="space-y-8">
        {Array.from(rosterByTeam.entries()).map(([teamName, teamPlayers]) => (
          <section key={teamName} aria-labelledby={`team-${teamName}`}>
            <div className="mb-3 flex items-baseline gap-2 border-b-2 border-foreground/15 pb-2">
              <h2 id={`team-${teamName}`} className="font-heading text-2xl uppercase tracking-tight">
                {teamName}
              </h2>
              <span className="font-mono text-[11px] font-bold text-muted-foreground">
                {teamPlayers.length} {teamPlayers.length === 1 ? "zawodnik" : "zawodników"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {teamPlayers.map((player) => (
                <div
                  key={player.id}
                  className="group flex flex-col justify-between rounded-2xl border-2 border-foreground/20 bg-card p-4 transition-all hover:border-foreground/50 hover:shadow-[3px_3px_0_0_var(--foreground)]"
                >
                  <Link
                    href={`/trener/zawodnicy/${player.id}`}
                    className="flex items-start gap-3.5 focus:outline-none"
                  >
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 border-foreground/20 bg-muted">
                      {player.avatarUrl ? (
                        <Image
                          src={player.avatarUrl}
                          alt={`${player.firstName} ${player.lastName}`}
                          fill
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-heading text-lg font-bold text-muted-foreground">
                          {player.firstName[0]}{player.lastName[0]}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-black text-primary">
                          #{player.jerseyNumber ?? "—"}
                        </span>
                        <ChevronRight className="size-4 text-muted-foreground group-hover:translate-x-0.5 group-hover:text-foreground transition-all" />
                      </div>
                      <h3 className="truncate font-heading text-lg uppercase tracking-tight group-hover:text-primary transition-colors">
                        {player.firstName} {player.lastName}
                      </h3>
                      <p className="truncate font-mono text-[11px] font-semibold text-muted-foreground">
                        {player.ageGroup ? `(${player.ageGroup})` : ""}
                      </p>
                    </div>
                  </Link>

                  {(() => {
                    const playerAlerts = alertsByPlayerId.get(player.id);
                    if (!playerAlerts?.length) return null;
                    return (
                      <div className="mt-3 space-y-2">
                        {playerAlerts.map((playerAlert) => (
                          <div
                            key={playerAlert.type}
                            className={cn(
                              "flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[10px]",
                              playerAlert.severity === "danger"
                                ? "border-rose-500/30 bg-rose-500/10 text-rose-950 dark:text-rose-100"
                                : playerAlert.severity === "positive"
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100"
                                  : "border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-100"
                            )}
                          >
                            <CoachAlertIcon type={playerAlert.type} className="mt-0.5" />
                            <span>
                              <strong>{playerAlert.badgeText}</strong>
                              {" — "}
                              {playerAlert.description}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  {player.parentPhone ? (
                    <div className="mt-3.5 flex items-center justify-between border-t border-border/70 pt-2.5">
                      <span className="truncate font-mono text-[10px] uppercase text-muted-foreground">
                        {player.parentName ? `Opiekun: ${player.parentName}` : "Kontakt SOS"}
                      </span>
                      <a
                        href={`tel:${player.parentPhone}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-foreground/20 bg-background px-2 py-1 font-mono text-[10px] font-bold transition-colors hover:bg-primary hover:text-primary-foreground"
                      >
                        <Phone className="size-3" />
                        <span>{player.parentPhone}</span>
                      </a>
                    </div>
                  ) : (
                    <div className="mt-3.5 border-t border-border/70 pt-2.5">
                      <span className="font-mono text-[10px] italic text-muted-foreground/60">
                        Brak telefonu opiekuna
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {roster.length === 0 && (
        <div className="rounded-2xl border-2 border-foreground/20 p-8 text-center text-muted-foreground">
          <Users className="mx-auto size-8 text-muted-foreground/60 mb-2" />
          <p className="font-heading text-lg uppercase text-foreground">Brak zawodników w kadrze</p>
          <p className="text-xs mt-1">Żaden aktywny gracz nie jest przypisany do prowadzonych przez Ciebie zespołów.</p>
        </div>
      )}
    </div>
  );
}