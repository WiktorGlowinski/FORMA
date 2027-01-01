"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, FilterX, ListFilter } from "lucide-react";
import type { AuditLogFilters, AuditLogPage, AuditLogRow } from "@/lib/audit-log-types";

const TABLE_LABELS: Record<string, string> = {
  audit_logs: "Dziennik audytu",
  evaluation_reviews: "Druga ocena trenerska",
  evaluations: "Oceny",
  trainings: "Treningi",
  clubs: "Kluby",
  players: "Zawodnicy",
  teams: "Drużyny",
  team_coaches: "Sztab drużyn",
  profiles: "Profile",
  club_training_settings: "Ustawienia treningowe",
  club_fields: "Boiska",
  seasons: "Sezony",
  player_team_history: "Historia drużyny zawodnika",
  training_reviewers: "Recenzenci treningu",
  exercises: "Ćwiczenia",
  session_plans: "Konspekty treningów",
  session_plan_outcomes: "Wyniki celów",
  training_cycles: "Cykle treningowe",
  training_cycle_weeks: "Tygodnie cyklu",
  post_training_surveys: "Ankiety po treningu",
};

const FIELD_LABELS: Record<string, string> = {
  age_group: "Kategoria wiekowa",
  birth_date: "Data urodzenia",
  birth_year: "Rok urodzenia",
  club_id: "Klub",
  current_team_id: "Drużyna",
  email: "E-mail",
  full_name: "Imię i nazwisko",
  goal: "Cel",
  is_active: "Aktywny",
  name: "Nazwa",
  parent_email: "E-mail opiekuna",
  parent_phone: "Telefon opiekuna",
  phone: "Telefon",
  role: "Rola",
  score: "Ocena",
  status: "Status",
  team_id: "Drużyna",
};

const ACTION_LABELS: Record<string, string> = {
  INSERT: "Dodano",
  UPDATE: "Zmieniono",
  DELETE: "Usunięto",
  club_created: "Utworzono klub",
};

const ROLE_LABELS: Record<string, string> = {
  master_admin: "Master admin",
  club_admin: "Administrator klubu",
  coordinator: "Koordynator",
  coach: "Trener",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Tak" : "Nie";
  if (typeof value === "string" || typeof value === "number") return String(value) || "—";
  return JSON.stringify(value) ?? "—";
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString("pl-PL", {
    timeZone: "Europe/Warsaw",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getFieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

function getDiffs(log: AuditLogRow): { field: string; before: unknown; after: unknown }[] {
  if (!log.changedFields?.length) return [];
  return log.changedFields.map((field) => ({
    field,
    before: isRecord(log.oldData) ? log.oldData[field] : null,
    after: isRecord(log.newData) ? log.newData[field] : null,
  }));
}

function getCursorHref(filters: AuditLogFilters, cursor: NonNullable<AuditLogPage["nextCursor"]>): string {
  const params = new URLSearchParams({ view: "audit", sort: filters.sort ?? "desc" });
  if (filters.clubId) params.set("clubId", filters.clubId);
  if (filters.tableName) params.set("tableName", filters.tableName);
  if (filters.action) params.set("action", filters.action);
  if (filters.userId) params.set("userId", filters.userId);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  params.set("pageSize", String(filters.pageSize ?? 50));
  params.set("cursor", `${cursor.createdAt}~${cursor.id}~${cursor.direction}`);
  return `/master-admin?${params.toString()}`;
}

function ChangeDetails({ log }: { log: AuditLogRow }) {
  const diffs = getDiffs(log);
  return (
    <details className="min-w-36">
      <summary className="cursor-pointer font-heading text-xs font-bold uppercase text-primary">
        Zobacz różnice
      </summary>
      {diffs.length > 0 ? (
        <div className="mt-3 space-y-2">
          {diffs.map((diff) => (
            <div key={diff.field} className="grid gap-1 rounded-md border-2 border-foreground/15 bg-background p-2 sm:grid-cols-[minmax(8rem,0.7fr)_1fr_1fr]">
              <span className="font-mono text-[11px] font-bold">{getFieldLabel(diff.field)}</span>
              <span className="break-all font-mono text-[11px] text-muted-foreground">
                <span className="font-heading uppercase text-foreground/70">Było: </span>{formatValue(diff.before)}
              </span>
              <span className="break-all font-mono text-[11px]">
                <span className="font-heading uppercase text-foreground/70">Jest: </span>{formatValue(diff.after)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 font-mono text-xs text-muted-foreground">Brak zapisanych różnic dla tego wpisu.</p>
      )}
    </details>
  );
}

function LogSummary({ log }: { log: AuditLogRow }) {
  return (
    <>
      <span className="font-heading text-sm font-bold uppercase">{TABLE_LABELS[log.tableName] ?? log.tableName}</span>
      <span className="mt-1 block max-w-56 truncate font-mono text-[11px] text-muted-foreground">
        {log.changedFields?.length ? log.changedFields.map(getFieldLabel).join(", ") : "Brak listy pól"}
      </span>
    </>
  );
}

function LogMetadata({ log }: { log: AuditLogRow }) {
  const role = log.actorRole ? ROLE_LABELS[log.actorRole] ?? log.actorRole : "System";
  return (
    <>
      <p className="font-semibold">{log.authorName || log.authorEmail || "System"}</p>
      {log.authorEmail && log.authorName && <p className="break-all font-mono text-[11px] text-muted-foreground">{log.authorEmail}</p>}
      <p className="font-mono text-[10px] uppercase text-muted-foreground">{role}</p>
    </>
  );
}

export function getActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

export function getEntityLabel(entityType: string): string {
  return TABLE_LABELS[entityType] ?? entityType;
}

export function AuditLogsView({
  page,
  filters,
  clubs,
  error,
}: {
  page: AuditLogPage | null;
  filters: AuditLogFilters;
  clubs: { id: string; name: string }[];
  error: string | null;
}) {
  const rows = page?.rows ?? [];
  const sort = filters.sort ?? "desc";

  return (
    <div className="space-y-5">
      <section className="rounded-xl border-2 border-foreground/20 bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-2xl uppercase">Dziennik audytu</h2>
            <p className="font-mono text-xs text-muted-foreground">
              ok. {new Intl.NumberFormat("pl-PL").format(page?.totalEstimate ?? 0)} wpisów
            </p>
          </div>
          <Link
            href="/master-admin?view=audit"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border-2 border-foreground/20 bg-background px-3 font-heading text-xs font-bold uppercase hover:border-primary hover:text-primary"
          >
            <FilterX className="size-3.5" />
            Wyczyść filtry
          </Link>
        </div>

        <form action="/master-admin" method="get" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="view" value="audit" />
          <input type="hidden" name="pageSize" value={filters.pageSize ?? 50} />
          <label className="grid gap-1 font-heading text-xs font-bold uppercase">
            Klub
            <select
              name="clubId"
              defaultValue={filters.clubId ?? ""}
              aria-label="Filtruj po klubie"
              className="h-10 w-full rounded-md border-2 border-foreground/20 bg-background px-2 font-sans text-sm font-normal normal-case"
            >
              <option value="">Wszystkie kluby</option>
              {clubs.map((club) => <option key={club.id} value={club.id}>{club.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 font-heading text-xs font-bold uppercase">
            Tabela
            <select
              name="tableName"
              defaultValue={filters.tableName ?? ""}
              aria-label="Filtruj po zasobie"
              className="h-10 w-full rounded-md border-2 border-foreground/20 bg-background px-2 font-sans text-sm font-normal normal-case"
            >
              <option value="">Wszystkie tabele</option>
              {Object.entries(TABLE_LABELS).map(([table, label]) => <option key={table} value={table}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 font-heading text-xs font-bold uppercase">
            Akcja
            <select
              name="action"
              defaultValue={filters.action ?? ""}
              aria-label="Filtruj po akcji"
              className="h-10 w-full rounded-md border-2 border-foreground/20 bg-background px-2 font-sans text-sm font-normal normal-case"
            >
              <option value="">Wszystkie akcje</option>
              {Object.entries(ACTION_LABELS).map(([action, label]) => <option key={action} value={action}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 font-heading text-xs font-bold uppercase">
            Autor
            <input
              name="userId"
              type="search"
              defaultValue={filters.userId ?? ""}
              placeholder="E-mail lub UUID autora"
              aria-label="Filtruj po autorze"
              className="h-10 w-full rounded-md border-2 border-foreground/20 bg-background px-2 font-sans text-sm font-normal normal-case"
            />
          </label>
          <label className="grid gap-1 font-heading text-xs font-bold uppercase">
            Od
            <input name="from" type="date" defaultValue={filters.from ?? ""} className="h-10 rounded-md border-2 border-foreground/20 bg-background px-2 font-sans text-sm font-normal normal-case" />
          </label>
          <label className="grid gap-1 font-heading text-xs font-bold uppercase">
            Do
            <input name="to" type="date" defaultValue={filters.to ?? ""} className="h-10 rounded-md border-2 border-foreground/20 bg-background px-2 font-sans text-sm font-normal normal-case" />
          </label>
          <label className="grid gap-1 font-heading text-xs font-bold uppercase">
            Kolejność
            <select name="sort" defaultValue={sort} className="h-10 rounded-md border-2 border-foreground/20 bg-background px-2 font-sans text-sm font-normal normal-case">
              <option value="desc">Najnowsze</option>
              <option value="asc">Najstarsze</option>
            </select>
          </label>
          <div className="flex items-end">
            <button type="submit" className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md border-2 border-foreground bg-primary px-4 font-heading text-xs font-bold uppercase text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)]">
              <ListFilter className="size-4" />
              Filtruj
            </button>
          </div>
        </form>
      </section>

      {error && <p role="alert" className="rounded-md border-2 border-destructive/30 bg-destructive/10 p-3 font-mono text-sm text-destructive">{error}</p>}

      {!error && rows.length === 0 && (
        <div className="rounded-xl border-2 border-dashed border-foreground/20 bg-card p-8 text-center">
          <p className="font-heading text-xl uppercase">Brak wpisów audytowych</p>
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="hidden overflow-x-auto rounded-xl border-2 border-foreground/20 bg-card md:block">
            <table className="w-full min-w-[900px] text-left">
              <thead className="border-b-2 border-foreground/15 bg-muted/50 font-heading text-xs uppercase">
                <tr>
                  <th className="p-3">Data</th>
                  <th className="p-3">Klub</th>
                  <th className="p-3">Autor i rola</th>
                  <th className="p-3">Tabela / akcja</th>
                  <th className="p-3">Zmienione pola</th>
                  <th className="p-3">Szczegóły</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foreground/10">
                {rows.map((log) => (
                  <tr key={log.id} className="align-top">
                    <td className="whitespace-nowrap p-3 font-mono text-xs">{formatDate(log.createdAt)}</td>
                    <td className="p-3 text-sm">{log.clubName ?? "Bez klubu"}</td>
                    <td className="p-3 text-sm"><LogMetadata log={log} /></td>
                    <td className="p-3">
                      <LogSummary log={log} />
                      <span className="mt-1 block font-mono text-[10px] uppercase text-primary">{getActionLabel(log.action)}</span>
                    </td>
                    <td className="max-w-52 p-3 font-mono text-[11px]">{log.changedFields?.map(getFieldLabel).join(", ") || "—"}</td>
                    <td className="p-3"><ChangeDetails log={log} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {rows.map((log) => (
              <article key={log.id} className="space-y-3 rounded-xl border-2 border-foreground/20 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-heading text-xs font-bold uppercase text-primary">{getActionLabel(log.action)}</span>
                  <time className="font-mono text-[10px] text-muted-foreground">{formatDate(log.createdAt)}</time>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><p className="font-heading text-[10px] uppercase text-muted-foreground">Klub</p><p>{log.clubName ?? "Bez klubu"}</p></div>
                  <div><p className="font-heading text-[10px] uppercase text-muted-foreground">Tabela</p><p>{getEntityLabel(log.tableName)}</p></div>
                  <div className="col-span-2"><p className="font-heading text-[10px] uppercase text-muted-foreground">Autor i rola</p><LogMetadata log={log} /></div>
                  <div className="col-span-2"><p className="font-heading text-[10px] uppercase text-muted-foreground">Zmienione pola</p><p className="break-words font-mono text-xs">{log.changedFields?.map(getFieldLabel).join(", ") || "—"}</p></div>
                </div>
                <ChangeDetails log={log} />
              </article>
            ))}
          </div>
        </>
      )}

      <nav aria-label="Stronicowanie dziennika audytu" className="flex items-center justify-between gap-3">
        {page?.prevCursor ? (
          <Link href={getCursorHref(filters, page.prevCursor)} className="inline-flex min-h-11 items-center gap-1 rounded-md border-2 border-foreground/20 bg-card px-4 font-heading text-xs font-bold uppercase hover:border-primary hover:text-primary">
            <ChevronLeft className="size-4" /> Poprzednia strona
          </Link>
        ) : <span />}
        {page?.nextCursor && (
          <Link href={getCursorHref(filters, page.nextCursor)} className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-md border-2 border-foreground/20 bg-card px-4 font-heading text-xs font-bold uppercase hover:border-primary hover:text-primary">
            Następna strona <ChevronRight className="size-4" />
          </Link>
        )}
      </nav>
    </div>
  );
}
