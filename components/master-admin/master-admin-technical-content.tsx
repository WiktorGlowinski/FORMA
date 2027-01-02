"use client";

import { useEffect, useState } from "react";
import {
  getMasterAdminAiEventsAction,
  getMasterAdminClubUsageAction,
  getMasterAdminDataStatsAction,
  getMasterAdminNotificationStatsAction,
  getMasterAdminOverviewAction,
  getMasterAdminServerErrorsAction,
  purgeMasterAdminAuditLogsAction,
} from "@/app/actions/master-admin";
import type {
  MasterAdminAppEvent,
  MasterAdminClubUsage,
  MasterAdminDataStats,
  MasterAdminNotificationStat,
  MasterAdminOverview,
  MasterAdminView,
} from "@/lib/master-admin-dashboard-types";
import {
  AiPanel,
  ClubUsagePanel,
  DataPanel,
  ExternalLinksPanel,
  NotificationsPanel,
  ServerErrorsPanel,
  SystemOverviewPanel,
} from "@/components/master-admin/master-admin-technical-panels";

export function MasterAdminTechnicalContent({ view }: { view: MasterAdminView }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<MasterAdminOverview | null>(null);
  const [usage, setUsage] = useState<MasterAdminClubUsage[] | null>(null);
  const [usageDays, setUsageDays] = useState<7 | 30>(7);
  const [notifications, setNotifications] = useState<MasterAdminNotificationStat[] | null>(null);
  const [aiEvents, setAiEvents] = useState<MasterAdminAppEvent[] | null>(null);
  const [serverErrors, setServerErrors] = useState<MasterAdminAppEvent[] | null>(null);
  const [dataStats, setDataStats] = useState<MasterAdminDataStats | null>(null);
  const [purging, setPurging] = useState(false);
  const [purgeNotice, setPurgeNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      if (view === "links" || view === "audit") {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        if (view === "overview") {
          const result = await getMasterAdminOverviewAction();
          if (!active) return;
          if (result.success) {
            setError(null);
            setOverview(result.data);
          }
          else setError(result.error);
        } else if (view === "clubs") {
          const result = await getMasterAdminClubUsageAction(usageDays);
          if (!active) return;
          if (result.success) {
            setError(null);
            setUsage(result.data);
          }
          else setError(result.error);
        } else if (view === "notifications") {
          const result = await getMasterAdminNotificationStatsAction(30);
          if (!active) return;
          if (result.success) {
            setError(null);
            setNotifications(result.data);
          }
          else setError(result.error);
        } else if (view === "ai") {
          const result = await getMasterAdminAiEventsAction();
          if (!active) return;
          if (result.success) {
            setError(null);
            setAiEvents(result.data);
          }
          else setError(result.error);
        } else if (view === "errors") {
          const result = await getMasterAdminServerErrorsAction();
          if (!active) return;
          if (result.success) {
            setError(null);
            setServerErrors(result.data);
          }
          else setError(result.error);
        } else if (view === "data") {
          const result = await getMasterAdminDataStatsAction();
          if (!active) return;
          if (result.success) {
            setError(null);
            setDataStats(result.data);
          }
          else setError(result.error);
        }
      } catch {
        if (active) setError("Nie udało się pobrać danych tej zakładki.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [view, usageDays]);

  function changeUsageDays(days: 7 | 30) {
    setUsageDays(days);
    setUsage(null);
  }

  async function purgeAudit() {
    if (!window.confirm("Usunąć wpisy audytu starsze niż 12 miesięcy? Tej operacji nie można cofnąć.")) {
      return;
    }
    setPurging(true);
    setError(null);
    setPurgeNotice(null);
    try {
      const result = await purgeMasterAdminAuditLogsAction();
      if (!result.success) {
        setError(result.error);
        return;
      }
      setPurgeNotice(`Usunięto ${result.data.deletedCount} wpisów audytu.`);
      const statsResult = await getMasterAdminDataStatsAction();
      if (statsResult.success) setDataStats(statsResult.data);
      else setError(statsResult.error);
    } catch {
      setError("Nie udało się usunąć starych wpisów audytu.");
    } finally {
      setPurging(false);
    }
  }

  if (view === "overview") {
    return <SystemOverviewPanel loading={loading} error={error} data={overview} />;
  }
  if (view === "clubs") {
    return (
      <ClubUsagePanel
        loading={loading}
        error={error}
        data={usage}
        days={usageDays}
        onDaysChange={changeUsageDays}
      />
    );
  }
  if (view === "notifications") {
    return <NotificationsPanel loading={loading} error={error} data={notifications} />;
  }
  if (view === "ai") {
    return <AiPanel loading={loading} error={error} events={aiEvents} />;
  }
  if (view === "errors") {
    return (
      <div className="space-y-6">
        <ServerErrorsPanel loading={loading} error={error} events={serverErrors} />
        {purgeNotice && <p role="status" className="font-mono text-xs text-primary">{purgeNotice}</p>}
      </div>
    );
  }
  if (view === "data") {
    return (
      <div className="space-y-3">
        {purgeNotice && <p role="status" className="font-mono text-xs text-primary">{purgeNotice}</p>}
        <DataPanel
          loading={loading}
          error={error}
          data={dataStats}
          purging={purging}
          onPurge={() => void purgeAudit()}
        />
      </div>
    );
  }
  if (view === "links") return <ExternalLinksPanel />;
  return null;
}
