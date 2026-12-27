"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ClipboardList,
  Clock,
  Dumbbell,
  Printer,
  Search,
  Users,
  X,
} from "lucide-react";
import { PlanStatusBadge } from "@/components/session-plans/plan-status-badge";
import { BackLink } from "@/components/ui/back-link";
import { cn } from "@/lib/utils";
import type {
  CoachSessionPlanListItem,
  SessionPlanStatus,
} from "@/lib/session-plan-types";

type StatusFilter = "all" | SessionPlanStatus;
type TrainingStatusFilter = "all" | "scheduled" | "completed" | "cancelled";
type SortOption =
  | "date_desc"
  | "date_asc"
  | "updated_desc"
  | "team_asc"
  | "status";

const TRAINING_STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  scheduled: {
    label: "Zaplanowany",
    className: "border-primary/40 bg-primary/10 text-primary",
  },
  planned: {
    label: "Zaplanowany",
    className: "border-primary/40 bg-primary/10 text-primary",
  },
  completed: {
    label: "Zrealizowany",
    className: "border-plus/40 bg-plus/10 text-plus",
  },
  cancelled: {
    label: "Odwołany",
    className: "border-destructive/40 bg-destructive/10 text-destructive",
  },
};

function normalizeTrainingStatus(status: string): Exclude<TrainingStatusFilter, "all"> | "other" {
  if (status === "planned" || status === "scheduled") return "scheduled";
  if (status === "completed") return "completed";
  if (status === "cancelled") return "cancelled";
  return "other";
}

function formatTrainingDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("pl-PL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function formatUpdatedAt(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("pl-PL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Warsaw",
  }).format(parsed);
}

function formatTimeRange(startTime: string | null, endTime: string | null): string | null {
  const start = startTime ? startTime.slice(0, 5) : null;
  const end = endTime ? endTime.slice(0, 5) : null;
  if (start && end) return `${start}–${end}`;
  if (start) return start;
  return null;
}

function formatBlockCount(count: number): string {
  if (count === 1) return "1 ćwiczenie";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} ćwiczenia`;
  }
  return `${count} ćwiczeń`;
}

export function CoachSessionPlansList({
  plans,
}: {
  plans: CoachSessionPlanListItem[];
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [teamFilter, setTeamFilter] = useState<string>("all");
  const [trainingStatusFilter, setTrainingStatusFilter] =
    useState<TrainingStatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("date_desc");

  const teams = useMemo(() => {
    const byId = new Map<string, { id: string; label: string }>();
    for (const plan of plans) {
      if (!byId.has(plan.teamId)) {
        const label = plan.ageGroup
          ? `${plan.teamName} (${plan.ageGroup})`
          : plan.teamName;
        byId.set(plan.teamId, { id: plan.teamId, label });
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pl-PL", { numeric: true })
    );
  }, [plans]);

  const filteredPlans = useMemo(() => {
    const normalizedQuery = search.trim().toLocaleLowerCase("pl-PL");

    const filtered = plans.filter((plan) => {
      if (statusFilter !== "all" && plan.status !== statusFilter) return false;
      if (teamFilter !== "all" && plan.teamId !== teamFilter) return false;
      if (
        trainingStatusFilter !== "all" &&
        normalizeTrainingStatus(plan.trainingStatus) !== trainingStatusFilter
      ) {
        return false;
      }

      if (normalizedQuery) {
        const haystack = [
          plan.topic ?? "",
          plan.goal ?? "",
          plan.teamName,
          plan.ageGroup ?? "",
          plan.trainingDate,
        ]
          .join(" ")
          .toLocaleLowerCase("pl-PL");
        if (!haystack.includes(normalizedQuery)) return false;
      }

      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === "date_asc") {
        const cmp = a.trainingDate.localeCompare(b.trainingDate);
        if (cmp !== 0) return cmp;
        return (a.startTime ?? "").localeCompare(b.startTime ?? "");
      }
      if (sortBy === "updated_desc") {
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      if (sortBy === "team_asc") {
        const teamCmp = a.teamName.localeCompare(b.teamName, "pl-PL", {
          numeric: true,
        });
        if (teamCmp !== 0) return teamCmp;
        return b.trainingDate.localeCompare(a.trainingDate);
      }
      if (sortBy === "status") {
        if (a.status !== b.status) {
          return a.status === "ready" ? -1 : 1;
        }
        return b.trainingDate.localeCompare(a.trainingDate);
      }
      const cmp = b.trainingDate.localeCompare(a.trainingDate);
      if (cmp !== 0) return cmp;
      return (b.startTime ?? "").localeCompare(a.startTime ?? "");
    });

    return sorted;
  }, [plans, search, statusFilter, teamFilter, trainingStatusFilter, sortBy]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    statusFilter !== "all" ||
    teamFilter !== "all" ||
    trainingStatusFilter !== "all";

  function clearFilters() {
    setSearch("");
    setStatusFilter("all");
    setTeamFilter("all");
    setTrainingStatusFilter("all");
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <div>
        <BackLink href="/trener" className="mb-2">
          Do jednostek treningowych
        </BackLink>
        <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">
          Panel szkoleniowy
        </p>
        <h1 className="font-heading text-4xl uppercase tracking-tight">
          Konspekty ({plans.length})
        </h1>
        <p className="mt-2 text-xs text-muted-foreground sm:text-sm">
          Wszystkie zapisane konspekty razem z odpowiadającymi im treningami. Filtruj i sortuj, aby szybko otworzyć właściwy plan.
        </p>
      </div>

      {plans.length > 0 && (
        <section
          aria-label="Filtrowanie i sortowanie konspektów"
          className="print-card space-y-4 rounded-2xl border-2 border-foreground/20 bg-card p-4 shadow-[2px_2px_0_0_var(--foreground)]"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <label className="block min-w-0 flex-1">
              <span className="mb-1.5 block font-heading text-xs font-bold uppercase tracking-wider">
                Szukaj konspektu lub treningu
              </span>
              <span className="relative block">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  type="search"
                  aria-label="Szukaj konspektu lub treningu"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Np. temat, cel, drużyna lub data…"
                  className="min-h-11 w-full min-w-0 rounded-lg border-2 border-foreground/20 bg-background py-2 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </span>
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="lift inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg border-2 border-foreground/20 bg-background px-3 py-2 font-heading text-sm font-bold uppercase transition-colors hover:border-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto"
              >
                <X aria-hidden="true" className="size-4" />
                Wyczyść filtry
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block min-w-0">
              <span className="mb-1 block font-heading text-xs font-bold uppercase tracking-wider">
                Status konspektu
              </span>
              <select
                aria-label="Status konspektu"
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as StatusFilter)
                }
                className="min-h-11 w-full min-w-0 rounded-lg border-2 border-foreground/20 bg-background px-3 py-2 text-sm text-foreground focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Wszystkie</option>
                <option value="ready">Gotowe</option>
                <option value="draft">Szkice</option>
              </select>
            </label>

            <label className="block min-w-0">
              <span className="mb-1 block font-heading text-xs font-bold uppercase tracking-wider">
                Drużyna
              </span>
              <select
                aria-label="Drużyna"
                value={teamFilter}
                onChange={(event) => setTeamFilter(event.target.value)}
                className="min-h-11 w-full min-w-0 rounded-lg border-2 border-foreground/20 bg-background px-3 py-2 text-sm text-foreground focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Wszystkie drużyny</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block min-w-0">
              <span className="mb-1 block font-heading text-xs font-bold uppercase tracking-wider">
                Status treningu
              </span>
              <select
                aria-label="Status treningu"
                value={trainingStatusFilter}
                onChange={(event) =>
                  setTrainingStatusFilter(
                    event.target.value as TrainingStatusFilter
                  )
                }
                className="min-h-11 w-full min-w-0 rounded-lg border-2 border-foreground/20 bg-background px-3 py-2 text-sm text-foreground focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Wszystkie treningi</option>
                <option value="scheduled">Zaplanowane</option>
                <option value="completed">Zrealizowane</option>
                <option value="cancelled">Odwołane</option>
              </select>
            </label>

            <label className="block min-w-0">
              <span className="mb-1 block font-heading text-xs font-bold uppercase tracking-wider">
                Sortowanie
              </span>
              <select
                aria-label="Sortowanie"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as SortOption)}
                className="min-h-11 w-full min-w-0 rounded-lg border-2 border-foreground/20 bg-background px-3 py-2 text-sm text-foreground focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="date_desc">Data treningu (najnowsze)</option>
                <option value="date_asc">Data treningu (najstarsze)</option>
                <option value="updated_desc">Ostatnio edytowane</option>
                <option value="team_asc">Drużyna (A–Z)</option>
                <option value="status">Status konspektu</option>
              </select>
            </label>
          </div>

          <p aria-live="polite" className="font-mono text-[11px] text-muted-foreground">
            Konspekty: {filteredPlans.length} z {plans.length}
          </p>
        </section>
      )}

      {plans.length === 0 ? (
        <div className="print-card rounded-2xl border-2 border-foreground/20 bg-card p-8 text-center text-muted-foreground">
          <ClipboardList className="mx-auto mb-2 size-8 text-muted-foreground/60" aria-hidden />
          <p className="font-heading text-lg uppercase text-foreground">
            Brak zapisanych konspektów
          </p>
          <p className="mt-1 text-xs sm:text-sm">
            Otwórz dowolną jednostkę treningową, aby utworzyć pierwszy konspekt.
          </p>
          <Link
            href="/trener"
            className="lift mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-foreground bg-primary px-4 py-2 font-heading text-sm font-bold uppercase tracking-wide text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)]"
          >
            <Dumbbell className="size-4" aria-hidden />
            Przejdź do jednostek
          </Link>
        </div>
      ) : filteredPlans.length === 0 ? (
        <div
          role="status"
          className="print-card rounded-2xl border-2 border-foreground/20 bg-card p-6 text-center text-muted-foreground"
        >
          <p className="font-heading text-lg uppercase text-foreground">
            Nie znaleziono konspektów pasujących do filtrów
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="lift mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border-2 border-foreground/25 bg-background px-3 py-1.5 font-heading text-xs font-bold uppercase text-foreground hover:border-foreground"
          >
            <X className="size-3.5" aria-hidden />
            Wyczyść filtry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredPlans.map((plan) => {
            const trainingStatus =
              TRAINING_STATUS_META[plan.trainingStatus] ?? {
                label: plan.trainingStatus,
                className: "border-foreground/20 bg-muted text-muted-foreground",
              };
            const timeRange = formatTimeRange(plan.startTime, plan.endTime);
            const heading = plan.topic?.trim() || plan.goal?.trim() || "Konspekt treningu";
            const showGoalLine =
              Boolean(plan.topic?.trim()) && Boolean(plan.goal?.trim());
            const updatedLabel = formatUpdatedAt(plan.updatedAt);

            return (
              <article
                key={plan.planId}
                className="print-card flex flex-col justify-between gap-4 rounded-2xl border-2 border-foreground/20 bg-card p-4 transition-colors hover:border-foreground hover:shadow-[3px_3px_0_0_var(--foreground)]"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="size-3.5 text-primary" aria-hidden />
                        {formatTrainingDate(plan.trainingDate)}
                      </span>
                      {timeRange && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" aria-hidden />
                          {timeRange}
                        </span>
                      )}
                    </div>
                    <PlanStatusBadge
                      trainingId={plan.trainingId}
                      status={plan.status}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md border border-foreground/15 bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-bold text-foreground">
                      <Users className="size-3" aria-hidden />
                      {plan.teamName}
                      {plan.ageGroup ? ` (${plan.ageGroup})` : ""}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide",
                        trainingStatus.className
                      )}
                    >
                      {trainingStatus.label}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h2 className="font-heading text-xl font-bold uppercase leading-tight tracking-tight text-foreground break-words">
                      <Link
                        href={`/trener/${plan.trainingId}/konspekt`}
                        className="hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {heading}
                      </Link>
                    </h2>
                    {showGoalLine && (
                      <p className="line-clamp-2 text-xs text-muted-foreground sm:text-sm">
                        Cel: {plan.goal}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
                    <span>{formatBlockCount(plan.blockCount)}</span>
                    {updatedLabel && <span>Edycja: {updatedLabel}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t-2 border-foreground/10 pt-3">
                  <Link
                    href={`/trener/${plan.trainingId}/konspekt`}
                    className="lift inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-foreground bg-primary px-3 py-1.5 font-heading text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Otwórz konspekt
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                  <Link
                    href={`/trener/${plan.trainingId}/konspekt/druk`}
                    className="lift inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-foreground/20 bg-background px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-foreground hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Printer className="size-3.5" aria-hidden />
                    Drukuj
                  </Link>
                  <Link
                    href={`/trener/${plan.trainingId}`}
                    className="lift inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-foreground/20 bg-background px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-foreground hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Dumbbell className="size-3.5" aria-hidden />
                    Trening
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
