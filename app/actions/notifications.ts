"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase-server";
import { getActiveStaff } from "@/lib/access";
import { getErrorMessage } from "@/lib/error-message";
import { isPushConfigured, sendPushToUser, type PushPayload } from "@/lib/push";

type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export type NotificationPreferences = {
  evaluate_reminder: boolean;
  plan_draft_reminder: boolean;
  readiness_digest: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPushSubscriptionInput(value: unknown): value is PushSubscriptionInput {
  if (!isRecord(value) || typeof value.endpoint !== "string" || !isRecord(value.keys)) {
    return false;
  }

  return typeof value.keys.p256dh === "string"
    && typeof value.keys.auth === "string";
}

function isNotificationPreferences(value: unknown): value is NotificationPreferences {
  return isRecord(value)
    && typeof value.evaluate_reminder === "boolean"
    && typeof value.plan_draft_reminder === "boolean"
    && typeof value.readiness_digest === "boolean";
}

export async function subscribePushAction(subscription: unknown): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Zaloguj się na aktywne konto sztabu." };
    if (!staff.profile.club_id) {
      return { success: false, error: "Konto nie ma przypisanego klubu." };
    }
    if (!isPushSubscriptionInput(subscription)) {
      return { success: false, error: "Dane subskrypcji są nieprawidłowe." };
    }

    const { endpoint, keys } = subscription;
    if (
      !endpoint.startsWith("https://")
      || endpoint.length > 1000
      || keys.p256dh.length === 0
      || keys.p256dh.length > 200
      || keys.auth.length === 0
      || keys.auth.length > 100
    ) {
      return { success: false, error: "Dane subskrypcji są nieprawidłowe." };
    }

    const requestHeaders = await headers();
    const userAgent = requestHeaders.get("user-agent")?.slice(0, 300) ?? null;
    const supabase = await createClient();
    const { error } = await supabase.rpc("upsert_push_subscription", {
      p_endpoint: endpoint,
      p_p256dh: keys.p256dh,
      p_auth: keys.auth,
      p_user_agent: userAgent,
    });

    if (error) throw error;
    return { success: true };
  } catch (error: unknown) {
    console.error("Błąd zapisywania subskrypcji push:", getErrorMessage(error, "nieznany błąd"));
    return { success: false, error: "Nie udało się włączyć powiadomień." };
  }
}

export async function unsubscribePushAction(endpoint: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Zaloguj się na aktywne konto sztabu." };
    if (
      !staff.profile.club_id
      || typeof endpoint !== "string"
      || !endpoint.startsWith("https://")
      || endpoint.length > 1000
    ) {
      return { success: false, error: "Adres subskrypcji jest nieprawidłowy." };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", staff.user.id)
      .eq("club_id", staff.profile.club_id)
      .eq("endpoint", endpoint);

    if (error) throw error;
    return { success: true };
  } catch (error: unknown) {
    console.error("Błąd usuwania subskrypcji push:", getErrorMessage(error, "nieznany błąd"));
    return { success: false, error: "Nie udało się wyłączyć powiadomień." };
  }
}

export async function getNotificationPreferencesAction(): Promise<{
  success: boolean;
  preferences?: NotificationPreferences;
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Zaloguj się na aktywne konto sztabu." };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("notification_preferences")
      .select("evaluate_reminder, plan_draft_reminder, readiness_digest")
      .eq("user_id", staff.user.id)
      .maybeSingle();

    if (error) throw error;
    return {
      success: true,
      preferences: data ?? {
        evaluate_reminder: true,
        plan_draft_reminder: true,
        readiness_digest: true,
      },
    };
  } catch (error: unknown) {
    console.error("Błąd pobierania preferencji powiadomień:", getErrorMessage(error, "nieznany błąd"));
    return { success: false, error: "Nie udało się pobrać ustawień powiadomień." };
  }
}

export async function updateNotificationPreferencesAction(preferences: unknown): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Zaloguj się na aktywne konto sztabu." };
    if (!isNotificationPreferences(preferences)) {
      return { success: false, error: "Ustawienia powiadomień są nieprawidłowe." };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("notification_preferences")
      .upsert({ user_id: staff.user.id, ...preferences }, { onConflict: "user_id" });

    if (error) throw error;
    return { success: true };
  } catch (error: unknown) {
    console.error("Błąd zapisywania preferencji powiadomień:", getErrorMessage(error, "nieznany błąd"));
    return { success: false, error: "Nie udało się zapisać ustawień powiadomień." };
  }
}

export async function sendTestPushAction(): Promise<{
  success: boolean;
  error?: string;
  message?: string;
}> {
  try {
    const staff = await getActiveStaff();
    if (!staff) return { success: false, error: "Zaloguj się na aktywne konto sztabu." };
    if (!staff.profile.club_id) {
      return { success: false, error: "Konto nie ma przypisanego klubu." };
    }
    if (process.env.PUSH_DRY_RUN !== "1" && !isPushConfigured()) {
      return { success: false, error: "Powiadomienia push nie są skonfigurowane." };
    }

    const payload: PushPayload = {
      title: "Testowe powiadomienie FORMA",
      body: "Powiadomienia są włączone.",
      url: staff.profile.role === "coordinator" ? "/koordynator" : "/trener",
      tag: "forma-test",
    };
    const result = await sendPushToUser(staff.user.id, payload, {
      kind: "test",
      refKey: new Date().toISOString().slice(0, 16),
    });

    if (!result.success) return result;
    if (result.sentCount === 0) {
      return { success: false, error: "Brak aktywnej subskrypcji powiadomień." };
    }
    return {
      success: true,
      message: result.dryRun
        ? "Test zapisano w trybie testowym."
        : result.failedCount > 0
          ? "Test wysłano, ale nie do wszystkich urządzeń."
          : "Testowe powiadomienie wysłano.",
    };
  } catch (error: unknown) {
    console.error("Błąd wysyłania testowego powiadomienia:", getErrorMessage(error, "nieznany błąd"));
    return { success: false, error: "Nie udało się wysłać testowego powiadomienia." };
  }
}
