export const instant = false;

import { connection } from "next/server";
import { MasterAdminPanel } from "@/components/master-admin/master-admin-panel";
import { getMasterAdminDataAction, listAuditLogsAction } from "@/app/actions/master-admin";
import { getMasterBugReportsAction } from "@/app/actions/bug-reports";
import type { AuditLogCursor, AuditLogFilters } from "@/lib/audit-log-types";
import type { MasterAdminView } from "@/lib/master-admin-dashboard-types";

type SearchParams = Record<string, string | string[] | undefined>;

function getParam(searchParams: SearchParams, key: string): string | undefined {
  const value = searchParams[key];
  return typeof value === "string" ? value : undefined;
}

function getCursor(value: string | undefined): AuditLogCursor | undefined {
  if (!value) return undefined;
  const [createdAt, id, direction, ...extra] = value.split("~");
  if (!createdAt || !id || extra.length > 0 || (direction !== "after" && direction !== "before")) {
    return undefined;
  }
  return { createdAt, id, direction };
}

export default async function MasterAdminPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const params = await searchParams;
  const requestedView = getParam(params, "view");
  const validViews: MasterAdminView[] = [
    "overview",
    "clubs",
    "notifications",
    "ai",
    "errors",
    "data",
    "audit",
    "links",
  ];
  const initialView = validViews.find((view) => view === requestedView) ?? "overview";
  const pageSize = Number(getParam(params, "pageSize"));
  const auditFilters: AuditLogFilters = {
    clubId: getParam(params, "clubId"),
    tableName: getParam(params, "tableName"),
    action: getParam(params, "action"),
    userId: getParam(params, "userId"),
    from: getParam(params, "from"),
    to: getParam(params, "to"),
    sort: getParam(params, "sort") === "asc" ? "asc" : "desc",
    pageSize: Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 50,
    cursor: getCursor(getParam(params, "cursor")),
  };
  const [result, reportsResult, auditResult] = await Promise.all([
    getMasterAdminDataAction(),
    getMasterBugReportsAction(),
    initialView === "audit" ? listAuditLogsAction(auditFilters) : Promise.resolve(null),
  ]);
  const auditPage = auditResult?.success ? auditResult : null;
  const auditError = auditResult && !auditResult.success ? auditResult.error : null;
  return (
    <MasterAdminPanel
      initialClubs={result.clubs}
      initialLogs={result.logs}
      totalLogs={result.totalLogs}
      initialReports={reportsResult.reports}
      error={result.success ? null : result.error || "Nie udało się pobrać danych."}
      initialView={initialView}
      initialAuditPage={auditPage}
      auditFilters={auditFilters}
      auditError={auditError}
    />
  );
}
