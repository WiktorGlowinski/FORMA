export type MasterAdminDashboardResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

export type MasterAdminView =
  | "overview"
  | "clubs"
  | "notifications"
  | "ai"
  | "errors"
  | "data"
  | "audit"
  | "links";

export type MasterAdminPushRoleFilter =
  | "all"
  | "coach"
  | "coordinator"
  | "club_admin"
  | "master_admin";

export interface MasterAdminPushFilter {
  clubId: string | null;
  role: MasterAdminPushRoleFilter;
}

export interface MasterAdminPushAudience {
  recipientCount: number;
  deviceCount: number;
}

export interface MasterAdminPushSendResult {
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  dryRun: boolean;
}

export interface MasterAdminCronRun {
  status: string;
  startedAt: string | null;
  finishedAt: string | null;
  message: string | null;
}

export interface MasterAdminSystemHealth {
  cronRuns: MasterAdminCronRun[];
  httpErrors24h: number;
  httpTimeouts24h: number;
  latestMigration: string | null;
}

export interface MasterAdminDeploymentInfo {
  commitSha: string | null;
  commitMessage: string | null;
  environment: string | null;
  latestMigrationFile: string | null;
}

export interface MasterAdminEnvironmentConfig {
  name: string;
  configured: boolean;
}

export interface MasterAdminOverview {
  health: MasterAdminSystemHealth;
  deployment: MasterAdminDeploymentInfo;
}

export interface MasterAdminClubUsage {
  clubId: string;
  clubName: string;
  activeUsers: number;
  trainings: number;
  evaluatedPercent: number;
  surveyReturnPercent: number;
  readyPlans: number;
  totalPlans: number;
  pushSubscriptions: number;
}

export interface MasterAdminDataStats {
  tables: Record<string, number>;
  auditLogsBytes: number;
  sessionPlanImagesBytes: number;
}

export interface MasterAdminNotificationStat {
  day: string;
  kind: string;
  sentCount: number;
}

export interface MasterAdminAppEvent {
  id: string;
  createdAt: string;
  kind: "ai_call" | "ai_error" | "ai_fallback" | "server_error";
  source: string;
  durationMs: number | null;
  tokensIn: number | null;
  tokensOut: number | null;
  message: string | null;
}
