"use server";

import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { recordAppEvent } from "@/lib/app-events";
import { sendPushToUser } from "@/lib/push";
import type {
  MasterAdminDashboardResult,
  MasterAdminPushAudience,
  MasterAdminPushFilter,
  MasterAdminPushRoleFilter,
  MasterAdminPushSendResult,
} from "@/lib/master-admin-dashboard-types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PUSH_ROLES: MasterAdminPushRoleFilter[] = [
  "coach",
  "coordinator",
  "club_admin",
  "master_admin",
];

class MasterAdminAuthorizationError extends Error {}

function isPushRole(value: unknown): value is MasterAdminPushRoleFilter {
  return value === "all" || PUSH_ROLES.some((role) => role === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidFilter(value: unknown): value is MasterAdminPushFilter {
  if (!isRecord(value)) return false;
  const filter = value;
  return (
    (filter.clubId === null || (
      typeof filter.clubId === "string" && UUID_PATTERN.test(filter.clubId)
    ))
    && isPushRole(filter.role)
  );
}

async function requireMasterAdmin() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    throw new MasterAdminAuthorizationError("Brak aktywnej sesji użytkownika.");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!profile || profile.is_active === false || profile.role !== "master_admin") {
    throw new MasterAdminAuthorizationError("Ta operacja wymaga aktywnego konta master admina.");
  }
}

async function getPushAudience(filter: MasterAdminPushFilter): Promise<{
  userIds: string[];
  recipientCount: number;
  deviceCount: number;
}> {
  const userIds: string[] = [];
  const clubByUserId = new Map<string, string>();
  const pageSize = 1000;

  for (let from = 0; ; from += pageSize) {
    let query = supabaseAdmin
      .from("profiles")
      .select("id, club_id")
      .eq("is_active", true)
      .not("club_id", "is", null);
    if (filter.clubId) query = query.eq("club_id", filter.clubId);
    if (filter.role !== "all") query = query.eq("role", filter.role);
    const { data, error } = await query.order("id").range(from, from + pageSize - 1);
    if (error) throw error;
    for (const profile of data ?? []) {
      userIds.push(profile.id);
      if (profile.club_id) clubByUserId.set(profile.id, profile.club_id);
    }
    if ((data ?? []).length < pageSize) break;
  }

  const usersWithSubscriptions = new Set<string>();
  let deviceCount = 0;
  const userBatchSize = 100;
  for (let start = 0; start < userIds.length; start += userBatchSize) {
    const userBatch = userIds.slice(start, start + userBatchSize);
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await supabaseAdmin
        .from("push_subscriptions")
        .select("id, user_id, club_id")
        .in("user_id", userBatch)
        .order("id")
        .range(from, from + pageSize - 1);
      if (error) throw error;
      const subscriptions = data ?? [];
      for (const subscription of subscriptions) {
        if (clubByUserId.get(subscription.user_id) === subscription.club_id) {
          usersWithSubscriptions.add(subscription.user_id);
          deviceCount += 1;
        }
      }
      if (subscriptions.length < pageSize) break;
    }
  }

  const subscribedUserIds = userIds.filter((id) => usersWithSubscriptions.has(id));
  return {
    userIds: subscribedUserIds,
    recipientCount: subscribedUserIds.length,
    deviceCount,
  };
}

function validateAnnouncement(
  title: unknown,
  body: unknown,
  url: unknown,
):
  | { success: true; title: string; body: string; url: string }
  | { success: false; error: string } {
  if (typeof title !== "string" || title.trim().length < 1 || title.trim().length > 60) {
    return { success: false, error: "Tytuł musi mieć od 1 do 60 znaków." };
  }
  if (typeof body !== "string" || body.trim().length < 1 || body.trim().length > 180) {
    return { success: false, error: "Treść musi mieć od 1 do 180 znaków." };
  }
  if (
    typeof url !== "string"
    || url.trim().length < 1
    || url.trim().length > 500
    || !url.startsWith("/")
    || url.startsWith("//")
    || url.includes("\\")
    || /[\u0000-\u001f]/.test(url)
  ) {
    return {
      success: false,
      error: "Adres po kliknięciu musi być bezpieczną ścieżką aplikacji zaczynającą się od /.",
    };
  }
  return { success: true, title: title.trim(), body: body.trim(), url: url.trim() };
}

async function logPushActionFailure(source: string, error: unknown) {
  if (error instanceof MasterAdminAuthorizationError) return;
  await recordAppEvent({
    kind: "server_error",
    source,
    message: "Nie udało się wykonać operacji wysyłki push.",
  });
}

export async function previewMasterAdminPushAudienceAction(
  filter: unknown,
): Promise<MasterAdminDashboardResult<MasterAdminPushAudience>> {
  try {
    await requireMasterAdmin();
    if (!isValidFilter(filter)) {
      return { success: false, error: "Filtr odbiorców jest nieprawidłowy." };
    }
    const audience = await getPushAudience(filter);
    return {
      success: true,
      data: {
        recipientCount: audience.recipientCount,
        deviceCount: audience.deviceCount,
      },
    };
  } catch (error: unknown) {
    await logPushActionFailure("previewMasterAdminPushAudienceAction", error);
    return { success: false, error: "Nie udało się sprawdzić odbiorców powiadomienia." };
  }
}

export async function sendMasterAdminPushAnnouncementAction(input: unknown): Promise<
  MasterAdminDashboardResult<MasterAdminPushSendResult>
> {
  try {
    await requireMasterAdmin();
    if (!isRecord(input)) {
      return { success: false, error: "Dane ogłoszenia są nieprawidłowe." };
    }
    const filter = input.filter;
    if (!isValidFilter(filter)) {
      return { success: false, error: "Filtr odbiorców jest nieprawidłowy." };
    }
    const announcement = validateAnnouncement(input.title, input.body, input.url);
    if (!announcement.success) return { success: false, error: announcement.error };
    const expectedRecipientCount = input.expectedRecipientCount;
    const expectedDeviceCount = input.expectedDeviceCount;
    if (
      typeof expectedRecipientCount !== "number"
      || !Number.isSafeInteger(expectedRecipientCount)
      || expectedRecipientCount < 0
      || typeof expectedDeviceCount !== "number"
      || !Number.isSafeInteger(expectedDeviceCount)
      || expectedDeviceCount < 0
    ) {
      return { success: false, error: "Najpierw sprawdź liczbę odbiorców i urządzeń." };
    }

    const audience = await getPushAudience(filter);
    if (
      audience.recipientCount !== expectedRecipientCount
      || audience.deviceCount !== expectedDeviceCount
    ) {
      return {
        success: false,
        error: "Liczba odbiorców lub urządzeń uległa zmianie. Sprawdź podgląd ponownie.",
      };
    }
    if (audience.recipientCount === 0) {
      return { success: false, error: "Brak aktywnych subskrypcji dla wybranych odbiorców." };
    }

    const campaignId = randomUUID();
    let sentCount = 0;
    let failedCount = 0;
    const batchSize = 10;

    for (let start = 0; start < audience.userIds.length; start += batchSize) {
      const batch = audience.userIds.slice(start, start + batchSize);
      const results = await Promise.all(batch.map((userId) => sendPushToUser(
        userId,
        {
          title: announcement.title,
          body: announcement.body,
          url: announcement.url,
          tag: `announcement:${campaignId}`,
        },
        { kind: "announcement", refKey: campaignId },
      )));
      for (const result of results) {
        if (result.success) {
          sentCount += result.sentCount;
          failedCount += result.failedCount;
        } else {
          failedCount += 1;
        }
      }
    }

    return {
      success: true,
      data: {
        recipientCount: audience.recipientCount,
        sentCount,
        failedCount,
        dryRun: process.env.PUSH_DRY_RUN === "1",
      },
    };
  } catch (error: unknown) {
    await logPushActionFailure("sendMasterAdminPushAnnouncementAction", error);
    return { success: false, error: "Nie udało się wysłać ogłoszenia push." };
  }
}
