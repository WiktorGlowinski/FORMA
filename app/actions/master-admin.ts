"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { sendStaffInviteEmail } from "@/lib/brevo";
import type { ClubAdminInfo } from "@/lib/club-admin-types";
import { getErrorMessage } from "@/lib/error-message";
import {
  createInvitedAccount,
  getPendingInviteIds,
  INVITE_VALIDITY_LABEL,
  regenerateInviteLink,
} from "@/lib/invitations";
import type { AuditLogCursor, AuditLogFilters, AuditLogRow } from "@/lib/audit-log-types";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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

async function sendClubAdminInvite(params: {
  to: string;
  fullName: string;
  clubName: string;
  inviteUrl: string;
}): Promise<boolean> {
  try {
    await sendStaffInviteEmail({
      ...params,
      roleLabel: "Administrator klubu",
      invitedBy: "platform",
      validityLabel: INVITE_VALIDITY_LABEL,
    });
    return true;
  } catch (error: unknown) {
    console.error("[master-admin] Nie udało się wysłać zaproszenia:", getErrorMessage(error, "nieznany błąd"));
    return false;
  }
}

export async function createClubWithAdminAction(payload: {
  clubName: string;
  slug: string;
  adminName: string;
  adminEmail: string;
}) {
  try {
    const { user: masterAdmin } = await requireMasterAdmin();
    const input: unknown = payload;
    if (
      !isRecord(input)
      || typeof input.clubName !== "string"
      || typeof input.slug !== "string"
      || typeof input.adminName !== "string"
      || typeof input.adminEmail !== "string"
    ) {
      return { success: false as const, error: "Uzupełnij wszystkie wymagane pola." };
    }
    const clubName = input.clubName.trim();
    const slug = input.slug.trim().toLowerCase();
    const adminName = input.adminName.trim();
    const adminEmail = input.adminEmail.trim().toLowerCase();

    if (!clubName || !adminName || !adminEmail || !slug) {
      return { success: false as const, error: "Uzupełnij wszystkie wymagane pola." };
    }
    if (clubName.length > 120 || adminName.length > 120) {
      return { success: false as const, error: "Nazwa klubu oraz imię i nazwisko mogą mieć najwyżej 120 znaków." };
    }
    if (slug.length > 60 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return { success: false as const, error: "Slug może zawierać małe litery, cyfry i myślniki (do 60 znaków)." };
    }
    if (adminEmail.length > 254 || !EMAIL_PATTERN.test(adminEmail)) {
      return { success: false as const, error: "Podaj poprawny adres e-mail administratora." };
    }

    const { data: existingClub, error: existingClubError } = await supabaseAdmin
      .from("clubs")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    if (existingClubError) {
      return { success: false as const, error: "Nie udało się sprawdzić dostępności sluga." };
    }
    if (existingClub) {
      return { success: false as const, error: "Klub z tym slugiem już istnieje. Wybierz inny." };
    }

    const { data: club, error: clubError } = await supabaseAdmin
      .from("clubs")
      .insert({ name: clubName, slug, is_active: true })
      .select("id, name, slug, is_active, created_at")
      .single();
    if (clubError || !club) {
      return {
        success: false as const,
        error: clubError?.code === "23505"
          ? "Klub z tym slugiem już istnieje. Wybierz inny."
          : "Nie udało się utworzyć klubu.",
      };
    }

    // Kompensacja: bez konta administratora klub nie może zostać w bazie.
    const rollback = async (reason: string) => {
      const { error: rollbackError } = await supabaseAdmin.from("clubs").delete().eq("id", club.id);
      if (rollbackError) {
        console.error("[master-admin] Nie udało się wycofać klubu:", club.id, rollbackError.code);
        return { success: false as const, error: `${reason} Nie udało się też usunąć pustego klubu „${clubName}”.` };
      }
      return { success: false as const, error: `${reason} Klub nie został utworzony.` };
    };

    // Pozostałe wartości to domyślne ustawienia z bazy.
    const { error: settingsError } = await supabaseAdmin
      .from("club_training_settings")
      .insert({ club_id: club.id });
    if (settingsError) return rollback("Nie udało się zapisać domyślnych ustawień klubu.");

    let account: Awaited<ReturnType<typeof createInvitedAccount>>;
    try {
      account = await createInvitedAccount({
        email: adminEmail,
        fullName: adminName,
        role: "club_admin",
        clubId: club.id,
      });
    } catch (error: unknown) {
      console.error("[master-admin] Błąd tworzenia konta:", getErrorMessage(error, "nieznany błąd"));
      return rollback("Nie udało się utworzyć konta administratora.");
    }
    if (!account.success) {
      if (account.reason === "exists") return rollback(account.message);
      console.error("[master-admin] Błąd tworzenia konta:", account.reason, account.message);
      return rollback("Nie udało się utworzyć konta administratora.");
    }

    // Kolumna action dopuszcza tylko INSERT/UPDATE/DELETE. Wpis wyzwalacza nie zna autora
    // (zapis idzie przez service_role), dlatego ten wskazuje master admina.
    const { error: auditError } = await supabaseAdmin.from("audit_logs").insert({
      club_id: club.id,
      user_id: masterAdmin.id,
      actor_role: "master_admin",
      action: "INSERT",
      table_name: "clubs",
      record_id: club.id,
      old_data: null,
      new_data: { name: clubName, slug, admin_email: adminEmail },
      changed_fields: ["name", "slug", "admin_email"],
    });
    if (auditError) console.error("[master-admin] Błąd zapisu audytu klubu:", auditError.code);

    const emailSent = await sendClubAdminInvite({
      to: adminEmail,
      fullName: adminName,
      clubName,
      inviteUrl: account.inviteUrl,
    });

    revalidatePath("/master-admin");
    const admin: ClubAdminInfo = {
      id: account.userId,
      fullName: adminName,
      email: adminEmail,
      inviteStatus: "pending",
    };
    return {
      success: true as const,
      club: { ...club, admins: [admin] },
      emailSent,
      inviteUrl: emailSent ? null : account.inviteUrl,
    };
  } catch (error: unknown) {
    return { success: false as const, error: getErrorMessage(error, "Nie udało się utworzyć klubu.") };
  }
}

/** Nowy link zaproszenia dla administratora, który nie ustawił jeszcze hasła. */
async function refreshClubAdminInvite(clubId: string, adminId: string) {
  await requireMasterAdmin();
  if (
    typeof clubId !== "string" || typeof adminId !== "string"
    || !UUID_PATTERN.test(clubId) || !UUID_PATTERN.test(adminId)
  ) {
    throw new Error("Nieprawidłowy identyfikator klubu lub administratora.");
  }

  const { data: admin, error } = await supabaseAdmin
    .from("profiles")
    .select("full_name, email, clubs(name)")
    .eq("id", adminId)
    .eq("club_id", clubId)
    .eq("role", "club_admin")
    .eq("is_active", true)
    .maybeSingle();
  if (error || !admin) throw new Error("Nie znaleziono administratora tego klubu.");

  const link = await regenerateInviteLink(adminId);
  if (!link.success) throw new Error(link.error);

  const club: unknown = Array.isArray(admin.clubs) ? admin.clubs[0] : admin.clubs;
  return {
    inviteUrl: link.inviteUrl,
    email: String(admin.email),
    fullName: String(admin.full_name),
    clubName: isRecord(club) && typeof club.name === "string" ? club.name : "Klub Partnerski",
  };
}

export async function resendClubAdminInviteAction(clubId: string, adminId: string) {
  try {
    const invite = await refreshClubAdminInvite(clubId, adminId);
    const emailSent = await sendClubAdminInvite({
      to: invite.email,
      fullName: invite.fullName,
      clubName: invite.clubName,
      inviteUrl: invite.inviteUrl,
    });
    return { success: true as const, emailSent, inviteUrl: emailSent ? null : invite.inviteUrl };
  } catch (error: unknown) {
    return { success: false as const, error: getErrorMessage(error, "Nie udało się wysłać zaproszenia.") };
  }
}

export async function createClubAdminInviteLinkAction(clubId: string, adminId: string) {
  try {
    const { inviteUrl } = await refreshClubAdminInvite(clubId, adminId);
    return { success: true as const, inviteUrl };
  } catch (error: unknown) {
    return { success: false as const, error: getErrorMessage(error, "Nie udało się wygenerować linku.") };
  }
}

export async function setClubActiveAction(clubId: string, isActive: boolean) {
  try {
    const { supabase } = await requireMasterAdmin();
    if (typeof clubId !== "string" || !UUID_PATTERN.test(clubId) || typeof isActive !== "boolean") {
      return { success: false as const, error: "Nieprawidłowe dane klubu." };
    }
    const { data, error } = await supabase
      .from("clubs")
      .update({ is_active: isActive })
      .eq("id", clubId)
      .select("id")
      .maybeSingle();
    if (error || !data) return { success: false as const, error: "Nie udało się zmienić statusu klubu." };

    revalidatePath("/master-admin");
    return { success: true as const };
  } catch (error: unknown) {
    return { success: false as const, error: getErrorMessage(error, "Nie udało się zmienić statusu klubu.") };
  }
}

async function getClubAdmins(): Promise<Map<string, ClubAdminInfo[]>> {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, club_id, full_name, email")
    .eq("role", "club_admin")
    .eq("is_active", true)
    .not("club_id", "is", null)
    .order("created_at");
  if (error) throw error;

  const profiles = data || [];
  let pendingIds: Set<string> | null = null;
  try {
    pendingIds = await getPendingInviteIds(profiles.map((profile) => profile.id));
  } catch (statusError: unknown) {
    console.error("[master-admin] Błąd odczytu statusu zaproszeń:", getErrorMessage(statusError, "nieznany błąd"));
  }

  const admins = new Map<string, ClubAdminInfo[]>();
  for (const profile of profiles) {
    const clubAdmins = admins.get(profile.club_id) ?? [];
    clubAdmins.push({
      id: profile.id,
      fullName: profile.full_name,
      email: profile.email,
      inviteStatus: !pendingIds ? "unknown" : pendingIds.has(profile.id) ? "pending" : "accepted",
    });
    admins.set(profile.club_id, clubAdmins);
  }
  return admins;
}

export async function getMasterAdminDataAction() {
  try {
    const { supabase } = await requireMasterAdmin();
    const [clubsResult, logsResult, clubAdmins] = await Promise.all([
      supabase.from("clubs").select("id, name, slug, is_active, created_at").order("created_at", { ascending: false }).limit(500),
      supabase.from("audit_logs").select(`
        id, club_id, user_id, action, table_name, record_id, old_data, new_data, changed_fields, actor_role, created_at
      `, { count: "estimated" }).order("created_at", { ascending: false }).limit(5),
      getClubAdmins(),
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
      clubs: (clubsResult.data || []).map((club) => ({ ...club, admins: clubAdmins.get(club.id) ?? [] })),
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
