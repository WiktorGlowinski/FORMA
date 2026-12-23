"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Phone, ChevronRight, ChevronDown, Users, Loader2, AlertCircle, Search, X } from "lucide-react";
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
  const [teamSearch, setTeamSearch] = useState("");
  const [selectedAgeGroups, setSelectedAgeGroups] = useState<string[]>([]);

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
  const ageGroups = Array.from(
    new Set(
      roster.flatMap((player) => {
        const ageGroup = player.ageGroup?.trim();
        return ageGroup ? [ageGroup] : [];
      }),
    ),
  ).sort((a, b) => a.localeCompare(b, "pl-PL", { numeric: true }));
  const normalizedSearch = teamSearch.trim().toLocaleLowerCase("pl-PL");
  const filteredTeams = Array.from(rosterByTeam.entries()).filter(
    ([teamName, teamPlayers]) => {
      const matchesSearch =
        !normalizedSearch ||
        [teamName, ...teamPlayers.map((player) => player.ageGroup || "")]
          .some((value) => value.toLocaleLowerCase("pl-PL").includes(normalizedSearch));
      const matchesAgeGroup =
        selectedAgeGroups.length === 0 ||
        teamPlayers.some(
          (player) => player.ageGroup && selectedAgeGroups.includes(player.ageGroup.trim()),
        );
      return matchesSearch && matchesAgeGroup;
    },
  );
  const hasActiveFilters = normalizedSearch.length > 0 || selectedAgeGroups.length > 0;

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

      {roster.length > 0 && (
        <section
          aria-label="Filtrowanie drużyn"
          className="space-y-4 rounded-2xl border-2 border-foreground/20 bg-card p-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <label className="block min-w-0 flex-1">
              <span className="mb-1.5 block font-heading text-xs font-bold uppercase tracking-wider">
                Szukaj drużyny lub rocznika
              </span>
              <span className="relative block">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  type="search"
                  aria-label="Szukaj drużyny lub rocznika"
                  value={teamSearch}
                  onChange={(event) => setTeamSearch(event.target.value)}
                  placeholder="Np. U10 lub Orły"
                  className="min-h-11 w-full min-w-0 rounded-lg border-2 border-foreground/20 bg-background py-2 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </span>
            </label>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setTeamSearch("");
                  setSelectedAgeGroups([]);
                }}
                className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg border-2 border-foreground/20 px-3 py-2 font-heading text-sm font-bold uppercase transition-colors hover:border-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto"
              >
                <X aria-hidden="true" className="size-4" />
                Wyczyść filtry
              </button>
            )}
          </div>

          {ageGroups.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="font-heading text-xs font-bold uppercase tracking-wider">
                Wybierz roczniki
              </legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {ageGroups.map((ageGroup) => {
                  const isSelected = selectedAgeGroups.includes(ageGroup);
                  return (
                    <label
                      key={ageGroup}
                      className={cn(
                        "inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-lg border-2 px-3 py-2 text-sm font-bold transition-colors",
                        isSelected
                          ? "border-foreground bg-primary/15 text-foreground"
                          : "border-foreground/20 bg-background hover:border-foreground/50",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() =>
                          setSelectedAgeGroups((current) =>
                            isSelected
                              ? current.filter((value) => value !== ageGroup)
                              : [...current, ageGroup],
                          )
                        }
                        className="size-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                      <span className="break-words">{ageGroup}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          <p aria-live="polite" className="font-mono text-[11px] text-muted-foreground">
            Drużyny: {filteredTeams.length} z {rosterByTeam.size}
          </p>
        </section>
      )}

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
        {filteredTeams.map(([teamName, teamPlayers]) => (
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
        {roster.length > 0 && filteredTeams.length === 0 && (
          <div
            role="status"
            className="rounded-2xl border-2 border-foreground/20 p-6 text-center text-muted-foreground"
          >
            <p className="font-heading text-lg uppercase text-foreground">
              Nie znaleziono drużyn pasujących do filtrów
            </p>
          </div>
        )}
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