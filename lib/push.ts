import "server-only";

import * as webPush from "web-push";
import { getErrorMessage } from "@/lib/error-message";
import { supabaseAdmin } from "@/lib/supabase-admin";

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag: string;
  renotify?: boolean;
  timestamp?: number;
  lang?: string;
};

export type PushNotificationKind =
  | "evaluate_reminder"
  | "plan_draft_reminder"
  | "readiness_digest"
  | "upcoming_training"
  | "evaluate_followup"
  | "survey_not_sent"
  | "survey_low_response"
  | "signals_digest"
  | "coordinator_daily"
  | "coordinator_weekly"
  | "test"
  | "announcement";

type PushLogContext = {
  kind: PushNotificationKind;
  refKey: string;
};

export type SendPushResult =
  | { success: true; sentCount: number; dryRun: boolean; failedCount: number }
  | { success: false; error: string; rateLimited?: boolean; duplicate?: boolean };

type PushSubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

export function isPushConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      && process.env.VAPID_PRIVATE_KEY
      && process.env.VAPID_SUBJECT,
  );
}

function configureVapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;

  if (!publicKey || !privateKey || !subject) {
    throw new Error("Brak konfiguracji kluczy VAPID.");
  }

  webPush.setVapidDetails(subject, publicKey, privateKey);
}

function getStatusCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("statusCode" in error)) {
    return undefined;
  }

  return typeof error.statusCode === "number" ? error.statusCode : undefined;
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
  log: PushLogContext,
): Promise<SendPushResult> {
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("club_id, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile || profile.is_active === false || !profile.club_id) {
    return { success: true, sentCount: 0, dryRun: false, failedCount: 0 };
  }

  const { data: subscriptions, error: subscriptionsError } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId)
    .eq("club_id", profile.club_id);

  if (subscriptionsError) throw subscriptionsError;
  const rows = (subscriptions ?? []) as PushSubscriptionRow[];
  if (rows.length === 0) {
    return { success: false, error: "Brak aktywnej subskrypcji powiadomień." };
  }

  const dryRun = process.env.PUSH_DRY_RUN === "1";
  if (!dryRun) configureVapid();

  const { data: reservationId, error: reserveError } = await supabaseAdmin.rpc(
    "reserve_notification_log",
    {
      p_user_id: userId,
      p_kind: log.kind,
      p_ref_key: log.refKey,
    },
  );
  if (reserveError) throw reserveError;
  if (!reservationId) {
    if (log.kind === "test") {
      return {
        success: false,
        error: "Poczekaj chwilę przed kolejnym testem.",
        rateLimited: true,
      };
    }
    return {
      success: false,
      error: "To powiadomienie zostało już obsłużone.",
      duplicate: true,
    };
  }

  if (dryRun) {
    return { success: true, sentCount: rows.length, dryRun: true, failedCount: 0 };
  }

  let sentCount = 0;
  let failedCount = 0;

  for (const subscription of rows) {
    try {
      await webPush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        JSON.stringify(payload),
      );
    } catch (error: unknown) {
      const statusCode = getStatusCode(error);
      if (statusCode === 404 || statusCode === 410) {
        const { error: deleteError } = await supabaseAdmin
          .from("push_subscriptions")
          .delete()
          .eq("id", subscription.id)
          .eq("user_id", userId)
          .eq("club_id", profile.club_id);
        if (deleteError) throw deleteError;
        continue;
      }

      failedCount += 1;
      console.error(
        "Nie udało się wysłać powiadomienia push.",
        getErrorMessage(error, "Nieznany błąd"),
      );
      continue;
    }

    sentCount += 1;
    const { error: updateError } = await supabaseAdmin
      .from("push_subscriptions")
      .update({ last_success_at: new Date().toISOString() })
      .eq("id", subscription.id)
      .eq("user_id", userId)
      .eq("club_id", profile.club_id);
    if (updateError) throw updateError;
  }

  if (sentCount === 0) {
    const { error: deleteLogError } = await supabaseAdmin
      .from("notification_log")
      .delete()
      .eq("user_id", userId)
      .eq("kind", log.kind)
      .eq("ref_key", log.refKey);
    if (deleteLogError) throw deleteLogError;
    return { success: false, error: "Nie udało się wysłać powiadomienia." };
  }

  return { success: true, sentCount, dryRun: false, failedCount };
}
