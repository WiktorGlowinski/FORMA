"use client";

import { useMemo, useState } from "react";
import {
  Building2,
  Calendar,
  Check,
  ChevronDown,
  Code2,
  Copy,
  FilePlus2,
  FilterX,
  Pencil,
  Search,
  Trash2,
  User,
} from "lucide-react";

export type AuditLog = {
  id: string;
  clubId?: string | null;
  clubName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  oldData: unknown;
  newData: unknown;
  createdAt: string;
  authorName: string;
  authorEmail: string | null;
};

type Timeframe = "all" | "today" | "7d" | "30d";

const ACTION_META: Record<
  string,
  { label: string; badgeClass: string; icon: "add" | "edit" | "delete" | "club" }
> = {
  INSERT: {
    label: "Dodano",
    badgeClass: "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    icon: "add",
  },
  UPDATE: {
    label: "Zmieniono",
    badgeClass: "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    icon: "edit",
  },
  DELETE: {
    label: "Usunięto",
    badgeClass: "border-destructive/30 bg-destructive/10 text-destructive",
    icon: "delete",
  },
  club_created: {
    label: "Nowy klub",
    badgeClass: "border-primary/30 bg-primary/10 text-primary",
    icon: "club",
  },
};

const ENTITY_LABELS: Record<string, string> = {
  evaluations: "Oceny",
  trainings: "Treningi",
  clubs: "Kluby",
  players: "Zawodnicy",
  teams: "Drużyny",
  profiles: "Profile",
  seasons: "Sezony",
  fields: "Boiska",
};

const IGNORED_DIFF_KEYS = new Set(["updated_at"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Tak" : "Nie";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleString("pl-PL");
      }
    }
    return value || "—";
  }
  try {
    return JSON.stringify(value);
  } catch {
    return "Nie można odczytać";
  }
}

function prettyJson(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return "Nie można odczytać danych";
  }
}

function getChangedFields(oldData: unknown, newData: unknown) {
  if (!isPlainObject(oldData) || !isPlainObject(newData)) return [];
  const allKeys = Array.from(new Set([...Object.keys(oldData), ...Object.keys(newData)]));
  return allKeys
    .filter((key) => !IGNORED_DIFF_KEYS.has(key))
    .filter((key) => JSON.stringify(oldData[key]) !== JSON.stringify(newData[key]))
    .map((key) => ({
      key,
      before: oldData[key],
      after: newData[key],
    }));
}

function getLogSummary(log: AuditLog): string {
  const changes = getChangedFields(log.oldData, log.newData);
  if (changes.length > 0) {
    const previewKeys = changes.slice(0, 3).map((item) => item.key).join(", ");
    return changes.length > 3
      ? `Zmienione pola (${changes.length}): ${previewKeys}…`
      : `Zmienione pola: ${previewKeys}`;
  }
  const source = isPlainObject(log.newData)
    ? log.newData
    : isPlainObject(log.oldData)
      ? log.oldData
      : null;
  if (!source) return log.entityId ? `Rekord: ${log.entityId.slice(0, 8)}…` : "Brak szczegółów";
  const highlight =
    source.name || source.title || source.full_name || source.email || source.slug || source.date;
  if (typeof highlight === "string" && highlight.trim()) {
    return highlight;
  }
  const keys = Object.keys(source).filter((k) => source[k] !== null && source[k] !== undefined);
  return `${keys.length} ${keys.length === 1 ? "pole" : "pól"} w rekordzie`;
}

function ActionBadge({ action }: { action: string }) {
  const meta = ACTION_META[action] || {
    label: action,
    badgeClass: "border-foreground/20 bg-muted text-foreground",
    icon: "edit" as const,
  };
  const Icon =
    meta.icon === "add"
      ? FilePlus2
      : meta.icon === "delete"
        ? Trash2
        : meta.icon === "club"
          ? Building2
          : Pencil;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold uppercase ${meta.badgeClass}`}
    >
      <Icon className="size-3" />
      {meta.label}
    </span>
  );
}

export function getActionLabel(action: string): string {
  return ACTION_META[action]?.label || action;
}

export function getEntityLabel(entityType: string): string {
  return ENTITY_LABELS[entityType] || entityType;
}

const PAGE_SIZE = 40;

export function AuditLogsView({
  logs,
  clubs,
}: {
  logs: AuditLog[];
  clubs: { id: string; name: string }[];
}) {
  const [search, setSearch] = useState("");
  const [clubFilter, setClubFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");
  const [timeframe, setTimeframe] = useState<Timeframe>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [rawJsonIds, setRawJsonIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const distinctActions = useMemo(
    () => Array.from(new Set(logs.map((log) => log.action))).sort(),
    [logs],
  );
  const distinctEntities = useMemo(
    () => Array.from(new Set(logs.map((log) => log.entityType))).sort(),
    [logs],
  );
  const distinctClubs = useMemo(() => {
    const names = new Set<string>(clubs.map((c) => c.name));
    for (const log of logs) names.add(log.clubName);
    return Array.from(names).sort((a, b) => a.localeCompare(b, "pl"));
  }, [clubs, logs]);

  const filteredLogs = useMemo(() => {
    const query = search.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const minTimestamp =
      timeframe === "today"
        ? startOfToday
        : timeframe === "7d"
          ? now.getTime() - 7 * 24 * 60 * 60 * 1000
          : timeframe === "30d"
            ? now.getTime() - 30 * 24 * 60 * 60 * 1000
            : null;

    return logs.filter((log) => {
      if (clubFilter !== "all" && log.clubName !== clubFilter) return false;
      if (actionFilter !== "all" && log.action !== actionFilter) return false;
      if (entityFilter !== "all" && log.entityType !== entityFilter) return false;
      if (minTimestamp !== null && new Date(log.createdAt).getTime() < minTimestamp) return false;

      if (!query) return true;
      const haystack = [
        log.authorName,
        log.authorEmail || "",
        log.clubName,
        log.action,
        getActionLabel(log.action),
        log.entityType,
        getEntityLabel(log.entityType),
        log.entityId || "",
        prettyJson(log.oldData),
        prettyJson(log.newData),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [logs, search, clubFilter, actionFilter, entityFilter, timeframe]);

  const hasActiveFilters =
    search.trim() !== "" ||
    clubFilter !== "all" ||
    actionFilter !== "all" ||
    entityFilter !== "all" ||
    timeframe !== "all";

  function clearFilters() {
    setSearch("");
    setClubFilter("all");
    setActionFilter("all");
    setEntityFilter("all");
    setTimeframe("all");
    setVisibleCount(PAGE_SIZE);
  }

  function copyRecordId(recordId: string) {
    navigator.clipboard?.writeText(recordId);
    setCopiedId(recordId);
    setTimeout(() => setCopiedId((curr) => (curr === recordId ? null : curr)), 1500);
  }

  const visibleLogs = filteredLogs.slice(0, visibleCount);

  return (
    <div className="space-y-5">
      {/* Filter bar */}
      <section className="rounded-2xl border-2 border-foreground/20 bg-card p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-2xl uppercase">Dziennik audytu</h2>
            <p className="font-mono text-xs text-muted-foreground">
              Wyświetlono <span className="font-bold text-foreground">{filteredLogs.length}</span> z{" "}
              <span className="font-bold text-foreground">{logs.length}</span> wpisów
            </p>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-foreground/20 bg-background px-3 py-1.5 font-mono text-xs font-bold uppercase transition hover:border-destructive hover:text-destructive"
            >
              <FilterX className="size-3.5" />
              Wyczyść filtry
            </button>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Szukaj (autor, klub, ID, dane)..."
              className="h-10 w-full rounded-xl border-2 border-foreground/15 bg-background pr-3 pl-9 text-sm outline-none focus:border-primary"
            />
          </div>

          <select
            value={clubFilter}
            onChange={(e) => {
              setClubFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label="Filtruj po klubie"
            className="h-10 rounded-xl border-2 border-foreground/15 bg-background px-3 text-sm outline-none focus:border-primary"
          >
            <option value="all">Wszystkie kluby</option>
            {distinctClubs.map((club) => (
              <option key={club} value={club}>
                {club}
              </option>
            ))}
          </select>

          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label="Filtruj po akcji"
            className="h-10 rounded-xl border-2 border-foreground/15 bg-background px-3 text-sm outline-none focus:border-primary"
          >
            <option value="all">Wszystkie akcje</option>
            {distinctActions.map((action) => (
              <option key={action} value={action}>
                {getActionLabel(action)} ({action})
              </option>
            ))}
          </select>

          <select
            value={entityFilter}
            onChange={(e) => {
              setEntityFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label="Filtruj po zasobie"
            className="h-10 rounded-xl border-2 border-foreground/15 bg-background px-3 text-sm outline-none focus:border-primary"
          >
            <option value="all">Wszystkie zasoby</option>
            {distinctEntities.map((entity) => (
              <option key={entity} value={entity}>
                {getEntityLabel(entity)} ({entity})
              </option>
            ))}
          </select>
        </div>

        {/* Timeframe quick pills */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase text-muted-foreground">
            <Calendar className="size-3.5" /> Zakres:
          </span>
          {(
            [
              { id: "all", label: "Wszystkie" },
              { id: "today", label: "Dzisiaj" },
              { id: "7d", label: "Ostatnie 7 dni" },
              { id: "30d", label: "Ostatnie 30 dni" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTimeframe(item.id);
                setVisibleCount(PAGE_SIZE);
              }}
              className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold uppercase transition ${
                timeframe === item.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-foreground/15 bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* Logs list */}
      {filteredLogs.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-foreground/20 bg-card p-10 text-center">
          <p className="font-heading text-xl uppercase">Brak pasujących wpisów</p>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            Spróbuj zmienić kryteria wyszukiwania lub wyczyść aktywne filtry.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleLogs.map((log) => {
            const isExpanded = expandedId === log.id;
            const showRaw = Boolean(rawJsonIds[log.id]);
            const changes = getChangedFields(log.oldData, log.newData);
            const recordEntries = isPlainObject(log.newData)
              ? Object.entries(log.newData)
              : isPlainObject(log.oldData)
                ? Object.entries(log.oldData)
                : null;

            return (
              <div
                key={log.id}
                className={`overflow-hidden rounded-2xl border-2 bg-card transition ${
                  isExpanded ? "border-primary/50 shadow-sm" : "border-foreground/15 hover:border-foreground/30"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : log.id)}
                  className="flex w-full items-start justify-between gap-4 p-4 text-left"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <ActionBadge action={log.action} />
                      <span className="rounded-md border border-foreground/15 bg-background px-2 py-0.5 font-mono text-[11px] font-semibold">
                        {getEntityLabel(log.entityType)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                        <Building2 className="size-3" />
                        {log.clubName}
                      </span>
                      <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString("pl-PL", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-foreground">{getLogSummary(log)}</span>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                        <User className="size-3" />
                        <span className="font-semibold text-foreground/80">{log.authorName}</span>
                        {log.authorEmail && log.authorEmail !== log.authorName && (
                          <span className="hidden sm:inline">({log.authorEmail})</span>
                        )}
                      </span>
                    </div>
                  </div>
                  <ChevronDown
                    className={`mt-1 size-4 shrink-0 text-muted-foreground transition-transform ${
                      isExpanded ? "rotate-180 text-primary" : ""
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div className="border-t border-border bg-background/60 p-4 text-xs">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                        <span>Tabela: {log.entityType}</span>
                        {log.entityId && (
                          <>
                            <span>·</span>
                            <button
                              type="button"
                              onClick={() => copyRecordId(log.entityId!)}
                              className="inline-flex items-center gap-1 rounded border border-border bg-card px-1.5 py-0.5 hover:border-primary hover:text-primary"
                              title="Kopiuj ID rekordu"
                            >
                              ID: {log.entityId.slice(0, 8)}…
                              {copiedId === log.entityId ? (
                                <Check className="size-3 text-emerald-600" />
                              ) : (
                                <Copy className="size-3" />
                              )}
                            </button>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setRawJsonIds((curr) => ({ ...curr, [log.id]: !curr[log.id] }))
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 font-mono text-[11px] font-bold uppercase hover:border-primary hover:text-primary"
                      >
                        <Code2 className="size-3.5" />
                        {showRaw ? "Widok czytelny" : "Surowy JSON"}
                      </button>
                    </div>

                    {showRaw ? (
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <p className="mb-1 font-mono text-[10px] font-bold uppercase text-muted-foreground">
                            Stan poprzedni
                          </p>
                          <pre className="max-h-72 overflow-auto rounded-xl border border-border bg-muted p-3 font-mono text-[11px] whitespace-pre-wrap">
                            {prettyJson(log.oldData)}
                          </pre>
                        </div>
                        <div>
                          <p className="mb-1 font-mono text-[10px] font-bold uppercase text-muted-foreground">
                            Stan nowy
                          </p>
                          <pre className="max-h-72 overflow-auto rounded-xl border border-border bg-muted p-3 font-mono text-[11px] whitespace-pre-wrap">
                            {prettyJson(log.newData)}
                          </pre>
                        </div>
                      </div>
                    ) : changes.length > 0 ? (
                      <div className="overflow-x-auto rounded-xl border border-border bg-card">
                        <table className="w-full text-left">
                          <thead>
                            <tr className="border-b border-border bg-muted/60 font-mono text-[10px] uppercase text-muted-foreground">
                              <th className="px-3 py-2">Pole</th>
                              <th className="px-3 py-2">Przed zmianą</th>
                              <th className="px-3 py-2">Po zmianie</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border font-mono text-[11px]">
                            {changes.map((change) => (
                              <tr key={change.key}>
                                <td className="px-3 py-2 font-bold text-foreground">{change.key}</td>
                                <td className="px-3 py-2 text-destructive line-through decoration-destructive/60">
                                  {formatValue(change.before)}
                                </td>
                                <td className="px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-300">
                                  {formatValue(change.after)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : recordEntries ? (
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {recordEntries.map(([key, val]) => (
                          <div
                            key={key}
                            className="rounded-xl border border-border bg-card px-3 py-2"
                          >
                            <p className="font-mono text-[10px] font-bold uppercase text-muted-foreground">
                              {key}
                            </p>
                            <p className="mt-0.5 break-all font-mono text-[11px] text-foreground">
                              {formatValue(val)}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="font-mono text-xs text-muted-foreground">
                        Brak dodatkowych danych do wyświetlenia.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {visibleCount < filteredLogs.length && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                className="rounded-xl border-2 border-foreground/20 bg-card px-5 py-2.5 font-heading text-xs font-bold uppercase transition hover:border-primary hover:text-primary"
              >
                Pokaż więcej ({filteredLogs.length - visibleCount} pozostało)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
