"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, Building2, ExternalLink, LayoutDashboard, Plus, ScrollText, ShieldCheck } from "lucide-react";
import { ActionChip } from "@/components/ui/action-chip";
import { createClubWithAdminAction } from "@/app/actions/master-admin";
import { updateMasterBugReportAction } from "@/app/actions/bug-reports";
import { AuditLogsView, getActionLabel, getEntityLabel } from "@/components/master-admin/audit-logs-view";
import type { AuditLogFilters, AuditLogPage, AuditLogRow } from "@/lib/audit-log-types";

type Club = { id: string; name: string; slug: string; is_active: boolean; created_at: string };
type BugReport = {
  id: string; title: string; description: string; category: string; priority: string; status: string;
  page_url: string | null; screenshot_url: string | null;
  github_issue_number: number | null; github_issue_url: string | null;
  created_at: string;
};

type ActiveTab = "overview" | "audit";

export function MasterAdminPanel({
  initialClubs,
  initialLogs,
  totalLogs,
  initialReports,
  error,
  initialView,
  initialAuditPage,
  auditFilters,
  auditError,
}: {
  initialClubs: Club[];
  initialLogs: AuditLogRow[];
  totalLogs: number;
  initialReports: BugReport[];
  error: string | null;
  initialView: ActiveTab;
  initialAuditPage: AuditLogPage | null;
  auditFilters: AuditLogFilters;
  auditError: string | null;
}) {
  const activeTab = initialView;
  const [clubs, setClubs] = useState(initialClubs);
  const [clubName, setClubName] = useState("");
  const [slug, setSlug] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [reportStatuses, setReportStatuses] = useState<Record<string, string>>({});
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const [paidClubIds, setPaidClubIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = window.localStorage.getItem("forma-master-admin-paid-clubs");
      return saved ? JSON.parse(saved) as string[] : [];
    } catch {
      return [];
    }
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    startTransition(async () => {
      const result = await createClubWithAdminAction({ clubName, slug, adminName, adminEmail, adminPassword });
      if (!result.success || !result.club) {
        setFormError(result.error || "Nie udało się utworzyć klubu.");
        return;
      }
      setClubs((current) => [{
        ...result.club,
        is_active: true,
        created_at: new Date().toISOString(),
      }, ...current]);
      setClubName(""); setSlug(""); setAdminName(""); setAdminEmail(""); setAdminPassword("");
    });
  }

  function toggleLicense(clubId: string) {
    setPaidClubIds((current) => {
      const next = current.includes(clubId)
        ? current.filter((id) => id !== clubId)
        : [...current, clubId];
      window.localStorage.setItem("forma-master-admin-paid-clubs", JSON.stringify(next));
      return next;
    });
  }

  const recentLogs = initialLogs.slice(0, 5);

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col justify-between gap-4 border-b-2 border-foreground/15 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-primary">Platforma FORMA</p>
          <h1 className="mt-1 font-heading text-4xl uppercase tracking-tight sm:text-5xl">Master Admin</h1>
          <p className="mt-2 max-w-2xl font-mono text-xs text-muted-foreground">Zarządzaj klubami, pierwszymi administratorami i globalnym dziennikiem audytu.</p>
        </div>

        <div className="inline-flex w-fit rounded-xl border-2 border-foreground/15 bg-card p-1">
          <Link
            href="/master-admin"
            aria-current={activeTab === "overview" ? "page" : undefined}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 py-2 font-heading text-xs font-bold uppercase transition ${
              activeTab === "overview"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <LayoutDashboard className="size-3.5" />
            Przegląd i kluby
          </Link>
          <Link
            href="/master-admin?view=audit"
            aria-current={activeTab === "audit" ? "page" : undefined}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 py-2 font-heading text-xs font-bold uppercase transition ${
              activeTab === "audit"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ScrollText className="size-3.5" />
            Audit Logs
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                activeTab === "audit" ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-foreground"
              }`}
            >
              {totalLogs}
            </span>
          </Link>
        </div>
      </div>

      {error && <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

      {activeTab === "audit" ? (
        <AuditLogsView page={initialAuditPage} filters={auditFilters} clubs={clubs} error={auditError} />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2"><Plus className="size-5 text-primary" /><h2 className="font-heading text-2xl uppercase">Nowy klub</h2></div>
              {formError && <p className="mb-3 rounded-lg bg-destructive/10 p-3 text-xs text-destructive">{formError}</p>}
              <form onSubmit={submit} className="space-y-3">
                <input required value={clubName} onChange={(e) => setClubName(e.target.value)} placeholder="Nazwa klubu" className="h-11 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 text-sm" />
                <input required value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="slug-klubu" className="h-11 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm" />
                <input required value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="Imię i nazwisko pierwszego admina" className="h-11 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 text-sm" />
                <input required type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="admin@klub.pl" className="h-11 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 text-sm" />
                <input required minLength={6} type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="Hasło startowe" className="h-11 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 text-sm" />
                <button disabled={isPending} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-foreground bg-primary font-heading text-xs font-black uppercase text-primary-foreground shadow-[3px_3px_0_0_var(--foreground)]">{isPending ? "Tworzenie..." : "Utwórz klub i konto admina"}</button>
              </form>
            </section>
            <section className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2"><ShieldCheck className="size-5 text-primary" /><h2 className="font-heading text-2xl uppercase">Zgłoszenia błędów ({initialReports.length})</h2></div>
              <div className="space-y-2">{initialReports.length === 0 ? <p className="font-mono text-xs text-muted-foreground">Brak zgłoszeń.</p> : initialReports.map((report) => (
                <div key={report.id} className="rounded-xl border border-foreground/15 bg-background p-3">
                  <div className="flex items-start justify-between gap-2">
                    <details className="min-w-0 flex-1">
                      <summary className="cursor-pointer font-bold">
                        {report.title}
                        <span className="ml-2 font-mono text-[10px] uppercase text-muted-foreground">{report.priority} · {report.status}</span>
                      </summary>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{report.description}</p>
                      <div className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr_auto]">
                        <select value={reportStatuses[report.id] || report.status} onChange={(event) => setReportStatuses((current) => ({ ...current, [report.id]: event.target.value }))} className="rounded-lg border border-border bg-background px-2 py-1 text-xs">
                          <option value="new">Nowe</option>
                          <option value="in_progress">W toku</option>
                          <option value="resolved">Rozwiązane</option>
                          <option value="rejected">Odrzucone</option>
                        </select>
                        <input value={reportNotes[report.id] || ""} onChange={(event) => setReportNotes((current) => ({ ...current, [report.id]: event.target.value }))} placeholder="Notatka administratora" className="rounded-lg border border-border bg-background px-2 py-1 text-xs" />
                        <button type="button" onClick={() => startTransition(async () => { const result = await updateMasterBugReportAction(report.id, reportStatuses[report.id] || report.status, reportNotes[report.id] || ""); if (!result.success) setFormError(result.error || "Nie udało się zapisać."); })} className="rounded-lg bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">Zapisz</button>
                      </div>
                      <p className="mt-2 font-mono text-[10px] text-muted-foreground">{new Date(report.created_at).toLocaleString("pl-PL")} · {report.category}</p>
                      {report.page_url && <ActionChip href={report.page_url} className="mt-2" target="_blank" rel="noreferrer">Adres strony</ActionChip>}
                      {report.screenshot_url && <ActionChip href={report.screenshot_url} className="mt-2" target="_blank" rel="noreferrer">Otwórz zrzut ekranu</ActionChip>}
                    </details>
                    {report.github_issue_url && (
                      <a
                        href={report.github_issue_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-foreground/20 bg-card px-2 py-1 font-mono text-[10px] font-bold uppercase text-primary transition hover:border-primary hover:bg-primary/10"
                        title="Otwórz zgłoszenie na GitHubie"
                      >
                        {report.github_issue_number ? `GitHub #${report.github_issue_number}` : "GitHub Issue"}
                        <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}</div>
            </section>
            <section className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2"><Building2 className="size-5 text-primary" /><h2 className="font-heading text-2xl uppercase">Kluby ({clubs.length})</h2></div>
              <div className="space-y-2">{clubs.map((club) => { const isPaid = paidClubIds.includes(club.id); return <div key={club.id} className="flex items-center justify-between gap-3 rounded-xl border border-foreground/15 bg-background p-3"><div><p className="font-bold">{club.name}</p><p className="font-mono text-[11px] text-muted-foreground">{club.slug}</p><p className="mt-1 font-mono text-[10px] text-muted-foreground">{isPaid ? "Licencja oznaczona jako opłacona" : "Licencja nieoznaczona"}</p></div><div className="flex items-center gap-2"><span className="font-mono text-[10px] uppercase text-primary">{club.is_active ? "Aktywny" : "Wyłączony"}</span><button type="button" onClick={() => toggleLicense(club.id)} className={`rounded-lg border-2 px-3 py-2 font-mono text-[10px] font-bold uppercase transition ${isPaid ? "border-primary bg-primary text-primary-foreground" : "border-foreground/20 bg-card hover:border-primary hover:text-primary"}`}>{isPaid ? "Opłacona" : "Oznacz opłaconą"}</button></div></div>; })}</div>
            </section>
            <section className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ScrollText className="size-5 text-primary" />
                  <h2 className="font-heading text-2xl uppercase">Ostatni audyt</h2>
                </div>
                <Link
                  href="/master-admin?view=audit"
                  className="inline-flex items-center gap-1 rounded-lg border border-foreground/20 bg-background px-2.5 py-1 font-mono text-[11px] font-bold uppercase transition hover:border-primary hover:text-primary"
                >
                  Pełny dziennik ({totalLogs})
                  <ArrowRight className="size-3" />
                </Link>
              </div>
              <div className="space-y-2">
                {recentLogs.length === 0 ? (
                  <p className="font-mono text-xs text-muted-foreground">Brak wpisów audytowych.</p>
                ) : (
                  recentLogs.map((log) => (
                    <div key={log.id} className="flex items-center justify-between gap-3 rounded-xl border border-foreground/15 bg-background px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-bold">
                          {getActionLabel(log.action)} · <span className="font-mono font-normal text-muted-foreground">{getEntityLabel(log.tableName)}</span>
                        </p>
                        <p className="truncate font-mono text-[10px] text-muted-foreground">
                          {log.clubName} · {log.authorName}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString("pl-PL", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
