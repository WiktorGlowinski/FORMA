"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ExternalLink } from "lucide-react";
import {
  AI_INPUT_USD_PER_MILLION_TOKENS,
  AI_MONTHLY_BUDGET_USD,
  AI_MODEL_LABEL,
  AI_OUTPUT_USD_PER_MILLION_TOKENS,
} from "@/lib/ai/pricing";
import type {
  MasterAdminAppEvent,
  MasterAdminClubUsage,
  MasterAdminDataStats,
  MasterAdminEnvironmentConfig,
  MasterAdminNotificationStat,
  MasterAdminOverview,
} from "@/lib/master-admin-dashboard-types";

function SectionError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border-2 border-destructive/30 bg-destructive/10 p-3 font-mono text-xs text-destructive">
      {message}
    </p>
  );
}

export function PanelSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Ładowanie danych" className="space-y-3">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="motion-safe:animate-pulse h-16 rounded-xl border-2 border-foreground/15 bg-card"
        />
      ))}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border-2 border-foreground/20 bg-card p-4 shadow-[2px_2px_0_0_var(--foreground)] sm:p-5">
      <h2 className="mb-3 font-heading text-xl font-bold uppercase">{title}</h2>
      {children}
    </section>
  );
}

function displayOrMissing(value: string | null): string {
  return value?.trim() || "brak";
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} ${units[unitIndex]}`;
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("pl-PL");
}

export function SystemOverviewPanel({
  loading,
  error,
  data,
}: {
  loading: boolean;
  error: string | null;
  data: MasterAdminOverview | null;
}) {
  if (loading) return <PanelSkeleton />;
  if (!data) return <SectionError message={error} />;
  const latestRun = data.health.cronRuns[0];
  const migrationDiffers = Boolean(
    data.deployment.latestMigrationFile
    && data.health.latestMigration
    && data.deployment.latestMigrationFile !== data.health.latestMigration,
  );

  return (
    <div className="space-y-5">
      <SectionError message={error} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card title="Cron">
          <p className="font-mono text-lg font-bold">{latestRun?.status ?? "brak uruchomień"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {latestRun ? formatDate(latestRun.startedAt) : "Brak uruchomień forma-notifications."}
          </p>
          {latestRun?.message && <p className="mt-2 break-words text-xs">{latestRun.message}</p>}
        </Card>
        <Card title="Błędy HTTP · 24 h">
          <p className="font-mono text-3xl font-bold">{data.health.httpErrors24h}</p>
          <p className="text-xs text-muted-foreground">Błędy odpowiedzi lub transportu</p>
        </Card>
        <Card title="Timeouty · 24 h">
          <p className="font-mono text-3xl font-bold">{data.health.httpTimeouts24h}</p>
          <p className="text-xs text-muted-foreground">Przekroczony czas żądań</p>
        </Card>
        <Card title="Środowisko">
          <p className="font-mono text-lg font-bold">{displayOrMissing(data.deployment.environment)}</p>
          <p className="mt-1 text-xs text-muted-foreground">VERCEL_ENV</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Wdrożenie">
          <dl className="space-y-2 break-words font-mono text-xs">
            <div><dt className="text-muted-foreground">Commit</dt><dd>{displayOrMissing(data.deployment.commitSha)}</dd></div>
            <div><dt className="text-muted-foreground">Opis</dt><dd>{displayOrMissing(data.deployment.commitMessage)}</dd></div>
          </dl>
        </Card>
        <Card title="Migracje bazy">
          <dl className="space-y-2 font-mono text-xs">
            <div><dt className="text-muted-foreground">Produkcja</dt><dd>{displayOrMissing(data.health.latestMigration)}</dd></div>
            <div><dt className="text-muted-foreground">Wersja z builda</dt><dd>{displayOrMissing(data.deployment.latestMigrationFile)}</dd></div>
          </dl>
          {migrationDiffers && (
            <p role="alert" className="mt-3 rounded-lg border-2 border-destructive/30 bg-destructive/10 p-3 text-xs font-bold text-destructive">
              Wersja migracji bazy różni się od najnowszego pliku zbudowanego z aplikacją.
            </p>
          )}
        </Card>
      </div>

    </div>
  );
}

export function EnvironmentConfigurationPanel({
  loading,
  error,
  data,
}: {
  loading: boolean;
  error: string | null;
  data: MasterAdminEnvironmentConfig[] | null;
}) {
  if (loading) return <PanelSkeleton rows={2} />;
  if (!data) return <SectionError message={error} />;

  return (
    <div className="space-y-3">
      <SectionError message={error} />
      <Card title="Konfiguracja środowiska">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((item) => (
            <li key={item.name} className="flex items-center justify-between gap-3 rounded-lg border-2 border-foreground/15 bg-background px-3 py-2 font-mono text-xs">
              <span className="break-all">{item.name}</span>
              <span className="shrink-0 font-bold">{item.configured ? "ustawiona" : "brak"}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function UsageMetrics({ usage }: { usage: MasterAdminClubUsage }) {
  return (
    <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
      <div><dt className="text-muted-foreground">Aktywni użytkownicy</dt><dd className="font-mono font-bold">{usage.activeUsers}</dd></div>
      <div><dt className="text-muted-foreground">Treningi</dt><dd className="font-mono font-bold">{usage.trainings}</dd></div>
      <div><dt className="text-muted-foreground">Ocenione</dt><dd className="font-mono font-bold">{usage.evaluatedPercent}%</dd></div>
      <div><dt className="text-muted-foreground">Zwrot ankiet</dt><dd className="font-mono font-bold">{usage.surveyReturnPercent}%</dd></div>
      <div><dt className="text-muted-foreground">Konspekty gotowe</dt><dd className="font-mono font-bold">{usage.readyPlans}/{usage.totalPlans}</dd></div>
      <div><dt className="text-muted-foreground">Subskrypcje push</dt><dd className="font-mono font-bold">{usage.pushSubscriptions}</dd></div>
    </dl>
  );
}

export function ClubUsagePanel({
  loading,
  error,
  data,
  days,
  onDaysChange,
}: {
  loading: boolean;
  error: string | null;
  data: MasterAdminClubUsage[] | null;
  days: 7 | 30;
  onDaysChange: (days: 7 | 30) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-xs text-muted-foreground">Dane pogrupowane według klubu</p>
        <div className="flex gap-2">
          {[7, 30].map((period) => (
            <button
              key={period}
              type="button"
              aria-pressed={days === period}
              onClick={() => onDaysChange(period === 7 ? 7 : 30)}
              className="min-h-10 rounded-lg border-2 border-foreground/20 px-3 font-heading text-xs font-bold uppercase aria-pressed:border-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {period} dni
            </button>
          ))}
        </div>
      </div>
      <SectionError message={error} />
      {loading ? <PanelSkeleton /> : !data ? <SectionError message={error} /> : data.length === 0 ? (
        <p className="rounded-xl border-2 border-foreground/15 bg-card p-4 font-mono text-xs">Brak klubów.</p>
      ) : (
        <>
          <div className="space-y-3 sm:hidden">
            {data.map((usage) => (
              <Card key={usage.clubId} title={usage.clubName}>
                <UsageMetrics usage={usage} />
              </Card>
            ))}
          </div>
          <div className="hidden overflow-x-auto rounded-xl border-2 border-foreground/20 bg-card sm:block">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b-2 border-foreground/15 font-heading uppercase">
                <tr>{["Klub", "Użytkownicy", "Treningi", "Ocenione", "Ankiety", "Konspekty", "Push"].map((label) => <th key={label} className="px-3 py-2">{label}</th>)}</tr>
              </thead>
              <tbody>
                {data.map((usage) => (
                  <tr key={usage.clubId} className="border-b border-foreground/10 last:border-0">
                    <td className="px-3 py-2 font-bold">{usage.clubName}</td>
                    <td className="px-3 py-2 font-mono">{usage.activeUsers}</td>
                    <td className="px-3 py-2 font-mono">{usage.trainings}</td>
                    <td className="px-3 py-2 font-mono">{usage.evaluatedPercent}%</td>
                    <td className="px-3 py-2 font-mono">{usage.surveyReturnPercent}%</td>
                    <td className="px-3 py-2 font-mono">{usage.readyPlans}/{usage.totalPlans}</td>
                    <td className="px-3 py-2 font-mono">{usage.pushSubscriptions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function makeDailyTotals(stats: MasterAdminNotificationStat[]) {
  const totals = new Map<string, number>();
  for (const stat of stats) totals.set(stat.day, (totals.get(stat.day) ?? 0) + stat.sentCount);
  return Array.from(totals, ([day, count]) => ({ day: day.slice(5), count }));
}

export function NotificationsPanel({
  loading,
  error,
  data,
}: {
  loading: boolean;
  error: string | null;
  data: MasterAdminNotificationStat[] | null;
}) {
  if (loading) return <PanelSkeleton />;
  if (!data) return <SectionError message={error} />;
  const chartData = makeDailyTotals(data);
  return (
    <div className="space-y-4">
      <SectionError message={error} />
      <Card title="Wysłane powiadomienia · 30 dni">
        {chartData.length === 0 ? <p className="font-mono text-xs text-muted-foreground">Brak wysłanych powiadomień.</p> : (
          <div className="h-64 min-w-0" aria-label="Wykres wysłanych powiadomień dziennie">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="day" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Wysłane" fill="var(--primary)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
      <Card title="Według rodzaju i dnia">
        {data.length === 0 ? <p className="font-mono text-xs text-muted-foreground">Brak danych.</p> : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((stat) => (
              <li key={`${stat.day}-${stat.kind}`} className="flex items-center justify-between gap-3 rounded-lg border-2 border-foreground/15 bg-background px-3 py-2 text-xs">
                <span><span className="font-mono">{stat.day}</span><span className="ml-2">{stat.kind}</span></span>
                <strong className="font-mono">{stat.sentCount}</strong>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function makeAiDailyTotals(events: MasterAdminAppEvent[]) {
  const days = new Map<string, { calls: number; errors: number }>();
  for (const event of events) {
    const day = event.createdAt.slice(0, 10);
    const counts = days.get(day) ?? { calls: 0, errors: 0 };
    if (event.kind === "ai_call") counts.calls += 1;
    else counts.errors += 1;
    days.set(day, counts);
  }
  return Array.from(days, ([day, counts]) => ({ day: day.slice(5), ...counts }));
}

export function AiPanel({
  loading,
  error,
  events,
}: {
  loading: boolean;
  error: string | null;
  events: MasterAdminAppEvent[] | null;
}) {
  if (loading) return <PanelSkeleton />;
  if (!events) return <SectionError message={error} />;
  const calls = events.filter((event) => event.kind === "ai_call");
  const errors = events.filter((event) => event.kind === "ai_error" || event.kind === "ai_fallback");
  const tokensIn = calls.reduce((sum, event) => sum + (event.tokensIn ?? 0), 0);
  const tokensOut = calls.reduce((sum, event) => sum + (event.tokensOut ?? 0), 0);
  const estimatedCost = (
    tokensIn * AI_INPUT_USD_PER_MILLION_TOKENS
    + tokensOut * AI_OUTPUT_USD_PER_MILLION_TOKENS
  ) / 1_000_000;
  const budgetPercent = Math.min(100, (estimatedCost / AI_MONTHLY_BUDGET_USD) * 100);
  const chartData = makeAiDailyTotals(events);

  return (
    <div className="space-y-4">
      <SectionError message={error} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card title="Wywołania · 30 dni"><p className="font-mono text-3xl font-bold">{calls.length}</p></Card>
        <Card title="Błędy i tryb podstawowy"><p className="font-mono text-3xl font-bold">{errors.length}</p></Card>
        <Card title="Tokeny"><p className="font-mono text-sm">Wejście: {tokensIn.toLocaleString("pl-PL")}</p><p className="font-mono text-sm">Wyjście: {tokensOut.toLocaleString("pl-PL")}</p></Card>
        <Card title="Koszt szacowany"><p className="font-mono text-3xl font-bold">${estimatedCost.toFixed(4)}</p><p className="text-xs text-muted-foreground">{AI_MODEL_LABEL}</p></Card>
      </div>
      <Card title="Budżet · 30 dni">
        <p className="font-mono text-sm">Wykorzystano ${estimatedCost.toFixed(2)} z ${AI_MONTHLY_BUDGET_USD} USD</p>
        <div
          role="progressbar"
          aria-label="Wykorzystanie budżetu AI"
          aria-valuemin={0}
          aria-valuemax={AI_MONTHLY_BUDGET_USD}
          aria-valuenow={Math.min(estimatedCost, AI_MONTHLY_BUDGET_USD)}
          className="mt-2 h-4 overflow-hidden rounded-md border-2 border-foreground/30 bg-background"
        >
          <div className="h-full bg-primary" style={{ width: `${budgetPercent}%` }} />
        </div>
        <p className="mt-2 font-mono text-[10px] text-muted-foreground">
          Stawki orientacyjne na 1 mln tokenów: wejście ${AI_INPUT_USD_PER_MILLION_TOKENS}, wyjście ${AI_OUTPUT_USD_PER_MILLION_TOKENS}.
        </p>
      </Card>
      <Card title="Wywołania i błędy według dnia">
        {chartData.length === 0 ? <p className="font-mono text-xs text-muted-foreground">Brak zdarzeń AI.</p> : (
          <div className="h-64 min-w-0" aria-label="Wykres wywołań i błędów AI">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="day" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="calls" name="Wywołania" fill="var(--primary)" />
                <Bar dataKey="errors" name="Błędy / tryb podstawowy" fill="var(--minus)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}

export function ServerErrorsPanel({
  loading,
  error,
  events,
}: {
  loading: boolean;
  error: string | null;
  events: MasterAdminAppEvent[] | null;
}) {
  if (loading) return <PanelSkeleton />;
  if (!events) return <SectionError message={error} />;
  return (
    <div className="space-y-3">
      <SectionError message={error} />
      {events.length === 0 ? <p className="rounded-xl border-2 border-foreground/15 bg-card p-4 font-mono text-xs">Brak zarejestrowanych błędów serwera.</p> : (
        events.map((event) => (
          <article key={event.id} className="rounded-xl border-2 border-foreground/20 bg-card p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <strong className="font-heading uppercase">{event.source}</strong>
              <time className="font-mono text-xs text-muted-foreground">{formatDate(event.createdAt)}</time>
            </div>
            <p className="mt-2 break-words text-sm">{event.message ?? "Błąd serwera."}</p>
          </article>
        ))
      )}
    </div>
  );
}

const TABLE_LABELS: Record<string, string> = {
  audit_logs: "Dziennik audytu",
  bug_reports: "Zgłoszenia błędów",
  clubs: "Kluby",
  evaluation_reviews: "Drugie oceny",
  evaluations: "Oceny",
  notification_log: "Log powiadomień",
  players: "Zawodnicy",
  post_training_surveys: "Ankiety",
  profiles: "Profile",
  push_subscriptions: "Subskrypcje push",
  session_plans: "Konspekty",
  teams: "Drużyny",
  trainings: "Treningi",
};

export function DataPanel({
  loading,
  error,
  data,
  purging,
  onPurge,
}: {
  loading: boolean;
  error: string | null;
  data: MasterAdminDataStats | null;
  purging: boolean;
  onPurge: () => void;
}) {
  if (loading) return <PanelSkeleton />;
  if (!data) return <SectionError message={error} />;
  return (
    <div className="space-y-4">
      <SectionError message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Card title="Rozmiar audytu"><p className="font-mono text-2xl font-bold">{formatBytes(data.auditLogsBytes)}</p></Card>
        <Card title="Obrazy konspektów"><p className="font-mono text-2xl font-bold">{formatBytes(data.sessionPlanImagesBytes)}</p></Card>
      </div>
      <Card title="Przybliżona liczba wierszy">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(data.tables).map(([tableName, count]) => (
            <li key={tableName} className="flex items-center justify-between gap-3 rounded-lg border-2 border-foreground/15 bg-background px-3 py-2 text-xs">
              <span>{TABLE_LABELS[tableName] ?? tableName}</span>
              <strong className="font-mono">{Math.round(count).toLocaleString("pl-PL")}</strong>
            </li>
          ))}
        </ul>
        <p className="mt-3 font-mono text-[10px] text-muted-foreground">Wartości oszacowane z pg_class.reltuples.</p>
      </Card>
      <Card title="Czyszczenie audytu">
        <p className="mb-3 text-sm">Usuwa wpisy starsze niż 12 miesięcy. Operacji nie można cofnąć.</p>
        <button
          type="button"
          disabled={purging}
          onClick={onPurge}
          className="min-h-11 rounded-lg border-2 border-foreground bg-minus px-4 font-heading text-sm font-bold uppercase text-foreground shadow-[2px_2px_0_0_var(--foreground)] disabled:opacity-60"
        >
          {purging ? "Usuwanie..." : "Usuń audyt starszy niż 12 miesięcy"}
        </button>
      </Card>
    </div>
  );
}

const EXTERNAL_LINKS = [
  { label: "Supabase", href: "https://supabase.com/dashboard" },
  { label: "Vercel", href: "https://vercel.com/dashboard" },
  { label: "GitHub Actions", href: "https://github.com/WiktorGlowinski/aplikacja-sportowa/actions" },
  { label: "Portal Azure", href: "https://portal.azure.com/" },
  { label: "Search Console", href: "https://search.google.com/search-console" },
] as const;

export function ExternalLinksPanel() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {EXTERNAL_LINKS.map((item) => (
        <li key={item.label}>
          <a
            href={item.href}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-12 items-center justify-between rounded-xl border-2 border-foreground/20 bg-card px-4 font-heading text-lg font-bold uppercase shadow-[2px_2px_0_0_var(--foreground)]"
          >
            {item.label}<ExternalLink className="size-4" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}
