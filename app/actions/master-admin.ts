"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getErrorMessage } from "@/lib/error-message";
import type { AuditLogCursor, AuditLogFilters, AuditLogRow } from "@/lib/audit-log-types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeAuditDate(value: string | undefined, endOfDay: boolean): string | undefined {
  if (!value) return undefined;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const parsed = new Date(
    dateOnly
      ? `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`
      : value,
  );
  if (Number.isNaN(parsed.getTime()) || (dateOnly && parsed.toISOString().slice(0, 10) !== value)) {
    throw new Error("Podaj prawidłowy zakres dat.");
  }
  return parsed.toISOString();
}

function normalizeAuditRow(value: unknown): AuditLogRow {
  if (!isRecord(value)) throw new Error("Otrzymano nieprawidłowy wpis audytu.");

  const requiredString = (key: string) => {
    const field = value[key];
    if (typeof field !== "string") throw new Error("Otrzymano nieprawidłowy wpis audytu.");
    return field;
  };
  const nullableString = (key: string) => {
    const field = value[key];
    if (field !== null && typeof field !== "string") {
      throw new Error("Otrzymano nieprawidłowy wpis audytu.");
    }
    return field;
  };
  const changedFields = value.changed_fields;
  let normalizedChangedFields: string[] | null = null;
  if (changedFields !== null) {
    if (!Array.isArray(changedFields)) throw new Error("Otrzymano nieprawidłowy wpis audytu.");
    normalizedChangedFields = changedFields.map((field) => {
      if (typeof field !== "string") throw new Error("Otrzymano nieprawidłowy wpis audytu.");
      return field;
    });
  }

  return {
    id: requiredString("id"),
    clubId: nullableString("club_id"),
    clubName: nullableString("club_name"),
    userId: nullableString("user_id"),
    authorName: nullableString("author_name"),
    authorEmail: nullableString("author_email"),
    actorRole: nullableString("actor_role"),
    tableName: requiredString("table_name"),
    recordId: requiredString("record_id"),
    action: requiredString("action"),
    oldData: value.old_data,
    newData: value.new_data,
    changedFields: normalizedChangedFields,
    createdAt: requiredString("created_at"),
  };
}

async function requireMasterAdmin() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("Brak aktywnej sesji użytkownika.");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!profile || profile.is_active === false || profile.role !== "master_admin") {
    throw new Error("Ta operacja wymaga uprawnień master admina.");
  }
  return { user, supabase };
}

export async function createClubWithAdminAction(payload: {
  clubName: string;
  slug: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
}) {
  try {
    const { user: masterAdmin } = await requireMasterAdmin();
    const clubName = payload.clubName.trim();
    const slug = payload.slug.trim().toLowerCase();
    const adminName = payload.adminName.trim();
    const adminEmail = payload.adminEmail.trim().toLowerCase();

    if (!clubName || !adminName || !adminEmail || !slug) {
      return { success: false, error: "Uzupełnij wszystkie wymagane pola." };
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return { success: false, error: "Slug może zawierać małe litery, cyfry i myślniki." };
    }
    if (payload.adminPassword.length < 6) {
      return { success: false, error: "Hasło startowe musi mieć co najmniej 6 znaków." };
    }

    const { data: club, error: clubError } = await supabaseAdmin
      .from("clubs")
      .insert({ name: clubName, slug, is_active: true })
      .select("id, name, slug")
      .single();
    if (clubError || !club) {
      return { success: false, error: `Nie udało się utworzyć klubu: ${clubError?.message || "brak danych"}` };
    }

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: adminEmail,
      password: payload.adminPassword,
      email_confirm: true,
      user_metadata: {
        full_name: adminName,
        must_change_password: true,
      },
    });
    if (authError || !authData.user) {
      await supabaseAdmin.from("clubs").delete().eq("id", club.id);
      return { success: false, error: `Nie udało się utworzyć konta admina: ${authError?.message || "brak danych"}` };
    }

    const { error: profileError } = await supabaseAdmin.from("profiles").insert({
      id: authData.user.id,
      club_id: club.id,
      email: adminEmail,
      full_name: adminName,
      role: "club_admin",
      is_active: true,
    });
    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      await supabaseAdmin.from("clubs").delete().eq("id", club.id);
      return { success: false, error: `Nie udało się utworzyć profilu admina: ${profileError.message}` };
    }

    await supabaseAdmin.from("audit_logs").insert({
      club_id: club.id,
      user_id: masterAdmin.id,
      action: "club_created",
      table_name: "clubs",
      record_id: club.id,
      old_data: null,
      new_data: { club_id: club.id, name: clubName, slug, admin_email: adminEmail },
      created_at: new Date().toISOString(),
    });

    revalidatePath("/master-admin");
    return { success: true, club };
  } catch (error: unknown) {
    return { success: false, error: getErrorMessage(error, "Nie udało się utworzyć klubu.") };
  }
}

export async function getMasterAdminDataAction() {
  try {
    const { supabase } = await requireMasterAdmin();
    const [clubsResult, logsResult] = await Promise.all([
      supabase.from("clubs").select("id, name, slug, is_active, created_at").order("created_at", { ascending: false }).limit(500),
      supabase.from("audit_logs").select(`
        id, club_id, user_id, action, table_name, record_id, old_data, new_data, changed_fields, actor_role, created_at
      `, { count: "estimated" }).order("created_at", { ascending: false }).limit(5),
    ]);
    if (clubsResult.error) throw clubsResult.error;
    if (logsResult.error) throw logsResult.error;

    const clubNames = new Map((clubsResult.data || []).map((club) => [club.id, club.name]));
    const logs = logsResult.data || [];
    const userIds = Array.from(new Set(logs.map((log) => log.user_id).filter((id): id is string => Boolean(id))));

    const profileMap = new Map<string, { full_name: string | null; email: string | null }>();
    if (userIds.length > 0) {
      const { data: profilesData } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, email")
        .in("id", userIds);
      for (const profile of profilesData || []) {
        profileMap.set(profile.id, { full_name: profile.full_name, email: profile.email });
      }
    }

    return {
      success: true,
      clubs: clubsResult.data || [],
      totalLogs: logsResult.count ?? logs.length,
      logs: logs.map((log) => {
        const author = log.user_id ? profileMap.get(log.user_id) : undefined;
        return {
          id: log.id,
          clubId: log.club_id,
          clubName: (log.club_id ? clubNames.get(log.club_id) : undefined) || "Bez klubu",
          userId: log.user_id,
          authorName: author?.full_name || author?.email || log.user_id || "System",
          authorEmail: author?.email || null,
          actorRole: log.actor_role,
          tableName: log.table_name,
          recordId: log.record_id,
          action: log.action,
          oldData: log.old_data,
          newData: log.new_data,
          changedFields: log.changed_fields,
          createdAt: log.created_at,
        };
      }),
    };
  } catch (error: unknown) {
    return { success: false, error: getErrorMessage(error, "Nie udało się pobrać danych master admina."), clubs: [], logs: [], totalLogs: 0 };
  }
}

export async function listAuditLogsAction(filters: AuditLogFilters = {}) {
  try {
    const { supabase } = await requireMasterAdmin();
    const pageSizeInput = filters.pageSize ?? 50;
    if (!Number.isInteger(pageSizeInput) || pageSizeInput < 1) {
      throw new Error("Liczba wpisów na stronę musi być większa od zera.");
    }
    const pageSize = Math.min(pageSizeInput, 200);
    const sort = filters.sort ?? "desc";
    if (sort !== "asc" && sort !== "desc") throw new Error("Nieprawidłowy kierunek sortowania.");

    const clubId = filters.clubId?.trim();
    const userId = filters.userId?.trim();
    const tableName = filters.tableName?.trim();
    const action = filters.action?.trim();
    if (clubId && !UUID_PATTERN.test(clubId)) throw new Error("Nieprawidłowy identyfikator klubu.");
    if (userId && userId.length > 254) throw new Error("Nieprawidłowy filtr autora.");
    if (tableName && tableName.length > 80) throw new Error("Nieprawidłowy filtr tabeli.");
    if (action && action.length > 32) throw new Error("Nieprawidłowy filtr akcji.");

    const from = normalizeAuditDate(filters.from, false);
    const to = normalizeAuditDate(filters.to, true);
    if (from && to && from > to) throw new Error("Data początkowa nie może być późniejsza niż końcowa.");

    let cursor: AuditLogCursor | undefined;
    if (filters.cursor !== undefined) {
      const candidate: unknown = filters.cursor;
      if (
        !isRecord(candidate)
        || typeof candidate.createdAt !== "string"
        || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(candidate.createdAt)
        || Number.isNaN(new Date(candidate.createdAt).getTime())
        || typeof candidate.id !== "string"
        || !UUID_PATTERN.test(candidate.id)
        || (candidate.direction !== "after" && candidate.direction !== "before")
      ) {
        throw new Error("Nieprawidłowy kursor paginacji.");
      }
      cursor = {
        createdAt: candidate.createdAt,
        id: candidate.id,
        direction: candidate.direction,
      };
    }

    let countQuery = supabase
      .from("audit_logs_with_context")
      .select("id", { count: "estimated", head: true });
    let rowsQuery = supabase.from("audit_logs_with_context").select(
      "id, club_id, club_name, user_id, author_name, author_email, actor_role, table_name, record_id, action, old_data, new_data, changed_fields, created_at",
    );

    if (clubId) {
      countQuery = countQuery.eq("club_id", clubId);
      rowsQuery = rowsQuery.eq("club_id", clubId);
    }
    if (tableName) {
      countQuery = countQuery.eq("table_name", tableName);
      rowsQuery = rowsQuery.eq("table_name", tableName);
    }
    if (action) {
      countQuery = countQuery.eq("action", action);
      rowsQuery = rowsQuery.eq("action", action);
    }
    if (userId) {
      if (UUID_PATTERN.test(userId)) {
        countQuery = countQuery.eq("user_id", userId);
        rowsQuery = rowsQuery.eq("user_id", userId);
      } else {
        countQuery = countQuery.eq("author_email", userId);
        rowsQuery = rowsQuery.eq("author_email", userId);
      }
    }
    if (from) {
      countQuery = countQuery.gte("created_at", from);
      rowsQuery = rowsQuery.gte("created_at", from);
    }
    if (to) {
      countQuery = countQuery.lte("created_at", to);
      rowsQuery = rowsQuery.lte("created_at", to);
    }

    const isBeforeCursor = cursor?.direction === "before";
    const ascending = (sort === "asc") !== isBeforeCursor;
    rowsQuery = rowsQuery.order("created_at", { ascending }).order("id", { ascending });
    if (cursor) {
      const comparison = (sort === "asc") === (cursor.direction === "after") ? "gt" : "lt";
      rowsQuery = rowsQuery.or(
        `created_at.${comparison}.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.${comparison}.${cursor.id})`,
      );
    }
    rowsQuery = rowsQuery.limit(pageSize + 1);

    const [countResult, rowsResult] = await Promise.all([countQuery, rowsQuery]);
    if (countResult.error) throw countResult.error;
    if (rowsResult.error) throw rowsResult.error;

    const rawRows: unknown[] = rowsResult.data ?? [];
    const hasMore = rawRows.length > pageSize;
    const pageRows = rawRows.slice(0, pageSize).map(normalizeAuditRow);
    if (isBeforeCursor) pageRows.reverse();

    const canGoNext = isBeforeCursor ? pageRows.length > 0 : hasMore;
    const canGoPrevious = isBeforeCursor ? hasMore : Boolean(cursor && pageRows.length > 0);
    const first = pageRows[0];
    const last = pageRows[pageRows.length - 1];

    return {
      success: true as const,
      rows: pageRows,
      nextCursor: canGoNext && last
        ? { createdAt: last.createdAt, id: last.id, direction: "after" as const }
        : null,
      prevCursor: canGoPrevious && first
        ? { createdAt: first.createdAt, id: first.id, direction: "before" as const }
        : null,
      totalEstimate: countResult.count ?? 0,
    };
  } catch (error: unknown) {
    return {
      success: false as const,
      error: getErrorMessage(error, "Nie udało się pobrać dziennika audytu."),
      rows: [],
      nextCursor: null,
      prevCursor: null,
      totalEstimate: 0,
    };
  }
}
