export type AuditLogCursor = {
  createdAt: string;
  id: string;
  direction: "after" | "before";
};

export type AuditLogFilters = {
  clubId?: string;
  tableName?: string;
  action?: string;
  userId?: string;
  from?: string;
  to?: string;
  sort?: "asc" | "desc";
  pageSize?: number;
  cursor?: AuditLogCursor;
};

export type AuditLogRow = {
  id: string;
  clubId: string | null;
  clubName: string | null;
  userId: string | null;
  authorName: string | null;
  authorEmail: string | null;
  actorRole: string | null;
  tableName: string;
  recordId: string;
  action: string;
  oldData: unknown;
  newData: unknown;
  changedFields: string[] | null;
  createdAt: string;
};

export type AuditLogPage = {
  rows: AuditLogRow[];
  nextCursor: AuditLogCursor | null;
  prevCursor: AuditLogCursor | null;
  totalEstimate: number;
};
