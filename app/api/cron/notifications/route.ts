import { timingSafeEqual } from "node:crypto";
import { getErrorMessage } from "@/lib/error-message";
import { sendPushToUser, type PushNotificationKind, type PushPayload } from "@/lib/push";
import { supabaseAdmin } from "@/lib/supabase-admin";

const DAILY_LIMIT_PER_USER = 4;
const SEND_CONCURRENCY = 5;

type CandidateBase = {
  userId: string;
  teamName?: string;
};

type EvaluateCandidate = CandidateBase & {
  trainingId: string;
};

type PlanCandidate = CandidateBase & {
  trainingId: string;
  startTime: string;
  planStatus: string | null;
};

type UpcomingTrainingCandidate = CandidateBase & {
  trainingId: string;
  startTime: string;
  fieldName: string | null;
  planStatus: "ready" | "draft" | "none";
};

type EvaluateFollowupCandidate = CandidateBase & {
  trainingId: string;
  refKey: string;
};

type SurveyNotSentCandidate = CandidateBase & {
  trainingId: string;
};

type SurveyLowResponseCandidate = CandidateBase & {
  trainingId: string;
  answered: number;
  total: number;
  expiresAt: string;
};

type CoordinatorDailyCandidate = {
  userId: string;
  unevaluatedCount: number;
  missingPlansCount: number;
  signalsCount: number;
  refKey: string;
};

type CoordinatorWeeklyCandidate = {
  userId: string;
  refKey: string;
};

type ActiveNotificationKind =
  | "upcoming_training"
  | "evaluate_reminder"
  | "evaluate_followup"
  | "plan_draft_reminder"
  | "survey_not_sent"
  | "survey_low_response"
  | "coordinator_daily"
  | "coordinator_weekly";

type SentCounts = Record<ActiveNotificationKind, number>;

type NotificationTask = {
  userId: string;
  kind: Exclude<PushNotificationKind, "test">;
  refKey: string;
  payload: PushPayload;
  errorLabel: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseEvaluateCandidates(value: unknown): EvaluateCandidate[] {
  if (!Array.isArray(value)) throw new Error("Nieprawidłowa odpowiedź selektora ocen.");
  return value.map((row) => {
    if (
      !isRecord(row)
      || typeof row.training_id !== "string"
      || typeof row.user_id !== "string"
      || typeof row.team_name !== "string"
    ) {
      throw new Error("Nieprawidłowa odpowiedź selektora ocen.");
    }
    return {
      trainingId: row.training_id,
      userId: row.user_id,
      teamName: row.team_name,
    };
  });
}

function parsePlanCandidates(value: unknown): PlanCandidate[] {
  if (!Array.isArray(value)) throw new Error("Nieprawidłowa odpowiedź selektora konspektów.");
  return value.map((row) => {
    if (
      !isRecord(row)
      || typeof row.training_id !== "string"
      || typeof row.user_id !== "string"
      || typeof row.team_name !== "string"
      || typeof row.start_time !== "string"
      || (typeof row.plan_status !== "string" && row.plan_status !== null)
    ) {
      throw new Error("Nieprawidłowa odpowiedź selektora konspektów.");
    }
    return {
      trainingId: row.training_id,
      userId: row.user_id,
      teamName: row.team_name,
      startTime: row.start_time,
      planStatus: row.plan_status,
    };
  });
}

function parseUpcomingTrainingCandidates(value: unknown): UpcomingTrainingCandidate[] {
  if (!Array.isArray(value)) throw new Error("Nieprawidłowa odpowiedź selektora nadchodzących treningów.");
  return value.map((row) => {
    if (
      !isRecord(row)
      || typeof row.training_id !== "string"
      || typeof row.user_id !== "string"
      || typeof row.team_name !== "string"
      || typeof row.start_time !== "string"
      || (typeof row.field_name !== "string" && row.field_name !== null)
      || (row.plan_status !== "ready" && row.plan_status !== "draft" && row.plan_status !== "none")
    ) {
      throw new Error("Nieprawidłowa odpowiedź selektora nadchodzących treningów.");
    }
    return {
      trainingId: row.training_id,
      userId: row.user_id,
      teamName: row.team_name,
      startTime: row.start_time,
      fieldName: row.field_name,
      planStatus: row.plan_status,
    };
  });
}

function parseEvaluateFollowupCandidates(value: unknown): EvaluateFollowupCandidate[] {
  if (!Array.isArray(value)) throw new Error("Nieprawidłowa odpowiedź selektora przypomnienia dnia następnego.");
  return value.map((row) => {
    if (
      !isRecord(row)
      || typeof row.training_id !== "string"
      || typeof row.user_id !== "string"
      || typeof row.team_name !== "string"
      || typeof row.ref_key !== "string"
    ) {
      throw new Error("Nieprawidłowa odpowiedź selektora przypomnienia dnia następnego.");
    }
    return {
      trainingId: row.training_id,
      userId: row.user_id,
      teamName: row.team_name,
      refKey: row.ref_key,
    };
  });
}

function parseSurveyNotSentCandidates(value: unknown): SurveyNotSentCandidate[] {
  if (!Array.isArray(value)) throw new Error("Nieprawidłowa odpowiedź selektora niewysłanych ankiet.");
  return value.map((row) => {
    if (
      !isRecord(row)
      || typeof row.training_id !== "string"
      || typeof row.user_id !== "string"
      || typeof row.team_name !== "string"
    ) {
      throw new Error("Nieprawidłowa odpowiedź selektora niewysłanych ankiet.");
    }
    return {
      trainingId: row.training_id,
      userId: row.user_id,
      teamName: row.team_name,
    };
  });
}

function parseSurveyLowResponseCandidates(value: unknown): SurveyLowResponseCandidate[] {
  if (!Array.isArray(value)) throw new Error("Nieprawidłowa odpowiedź selektora niskiej frekwencji ankiet.");
  return value.map((row) => {
    if (
      !isRecord(row)
      || typeof row.training_id !== "string"
      || typeof row.user_id !== "string"
      || typeof row.team_name !== "string"
      || typeof row.answered !== "number"
      || typeof row.total !== "number"
      || typeof row.expires_at !== "string"
    ) {
      throw new Error("Nieprawidłowa odpowiedź selektora niskiej frekwencji ankiet.");
    }
    return {
      trainingId: row.training_id,
      userId: row.user_id,
      teamName: row.team_name,
      answered: row.answered,
      total: row.total,
      expiresAt: row.expires_at,
    };
  });
}

function parseCoordinatorDailyCandidates(value: unknown): CoordinatorDailyCandidate[] {
  if (!Array.isArray(value)) throw new Error("Nieprawidłowa odpowiedź selektora podsumowania dnia.");
  return value.map((row) => {
    if (
      !isRecord(row)
      || typeof row.user_id !== "string"
      || typeof row.unevaluated_count !== "number"
      || typeof row.missing_plans_count !== "number"
      || typeof row.signals_count !== "number"
      || typeof row.ref_key !== "string"
    ) {
      throw new Error("Nieprawidłowa odpowiedź selektora podsumowania dnia.");
    }
    return {
      userId: row.user_id,
      unevaluatedCount: row.unevaluated_count,
      missingPlansCount: row.missing_plans_count,
      signalsCount: row.signals_count,
      refKey: row.ref_key,
    };
  });
}

function parseCoordinatorWeeklyCandidates(value: unknown): CoordinatorWeeklyCandidate[] {
  if (!Array.isArray(value)) throw new Error("Nieprawidłowa odpowiedź selektora podsumowania tygodnia.");
  return value.map((row) => {
    if (
      !isRecord(row)
      || typeof row.user_id !== "string"
      || typeof row.ref_key !== "string"
    ) {
      throw new Error("Nieprawidłowa odpowiedź selektora podsumowania tygodnia.");
    }
    return {
      userId: row.user_id,
      refKey: row.ref_key,
    };
  });
}

function formatWarsawDayStartUtc(instant: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Warsaw",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(instant)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  const localAsUtcMs = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  const offsetMs = localAsUtcMs - instant.getTime();
  const midnightLocalAsUtcMs = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    0,
    0,
    0,
  );
  return new Date(midnightLocalAsUtcMs - offsetMs).toISOString();
}

function formatWarsawTime(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: "Europe/Warsaw",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function formatPolishCount(count: number, singular: string, few: string, many: string): string {
  if (count === 1) return `${count} ${singular}`;
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} ${few}`;
  }
  return `${count} ${many}`;
}

function buildCoordinatorDailyBody(candidate: CoordinatorDailyCandidate): string {
  const parts: string[] = [];
  if (candidate.unevaluatedCount > 0) {
    parts.push(
      `${formatPolishCount(
        candidate.unevaluatedCount,
        "trening bez oceny",
        "treningi bez oceny",
        "treningów bez oceny",
      )} (>24 h)`,
    );
  }
  if (candidate.missingPlansCount > 0) {
    parts.push(
      `${formatPolishCount(
        candidate.missingPlansCount,
        "trening bez konspektu",
        "treningi bez konspektu",
        "treningów bez konspektu",
      )} (7 dni)`,
    );
  }
  if (candidate.signalsCount > 0) {
    parts.push(
      formatPolishCount(
        candidate.signalsCount,
        "nowy sygnał",
        "nowe sygnały",
        "nowych sygnałów",
      ),
    );
  }
  return `${parts.join(", ")}.`;
}

function hasValidSecret(request: Request): boolean {
  const expected = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!expected || !authorization?.startsWith("Bearer ")) return false;

  const expectedBytes = Buffer.from(expected);
  const receivedBytes = Buffer.from(authorization.slice("Bearer ".length));
  return expectedBytes.length === receivedBytes.length
    && timingSafeEqual(expectedBytes, receivedBytes);
}

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  let nextIndex = 0;
  const workerCount = Math.min(limit, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const currentIndex = nextIndex;
        nextIndex += 1;
        await worker(items[currentIndex]);
      }
    }),
  );
}

async function sendCandidate(
  userId: string,
  kind: PushNotificationKind,
  refKey: string,
  payload: PushPayload,
): Promise<"sent" | "duplicate" | "failed"> {
  const result = await sendPushToUser(userId, payload, { kind, refKey });
  if (result.success) return result.sentCount > 0 ? "sent" : "failed";
  if (result.duplicate) return "duplicate";
  return "failed";
}

export async function POST(request: Request): Promise<Response> {
  if (!hasValidSecret(request)) {
    return jsonResponse({ error: "Brak autoryzacji." }, 401);
  }

  const sent: SentCounts = {
    upcoming_training: 0,
    evaluate_reminder: 0,
    evaluate_followup: 0,
    plan_draft_reminder: 0,
    survey_not_sent: 0,
    survey_low_response: 0,
    coordinator_daily: 0,
    coordinator_weekly: 0,
  };
  let skippedByDailyLimit = 0;
  let hasFailures = false;

  try {
    const now = new Date();
    const nowMs = now.getTime();
    const cutoff = new Date(nowMs - 90 * 24 * 60 * 60 * 1000).toISOString();
    const dayStartUtc = formatWarsawDayStartUtc(now);

    const [
      cleanupResult,
      upcomingResult,
      evaluateResult,
      followupResult,
      planResult,
      surveyNotSentResult,
      surveyLowResponseResult,
      coordinatorDailyResult,
      coordinatorWeeklyResult,
    ] = await Promise.all([
      supabaseAdmin
        .from("notification_log")
        .delete()
        .lt("sent_at", cutoff),
      supabaseAdmin.rpc("get_upcoming_training_candidates", {}),
      supabaseAdmin.rpc("get_evaluate_reminder_candidates", {}),
      supabaseAdmin.rpc("get_evaluate_followup_candidates", {}),
      supabaseAdmin.rpc("get_plan_draft_reminder_candidates", {}),
      supabaseAdmin.rpc("get_survey_not_sent_candidates", {}),
      supabaseAdmin.rpc("get_survey_low_response_candidates", {}),
      supabaseAdmin.rpc("get_coordinator_daily_candidates", {}),
      supabaseAdmin.rpc("get_coordinator_weekly_candidates", {}),
    ]);

    if (cleanupResult.error) throw cleanupResult.error;
    if (upcomingResult.error) throw upcomingResult.error;
    if (evaluateResult.error) throw evaluateResult.error;
    if (followupResult.error) throw followupResult.error;
    if (planResult.error) throw planResult.error;
    if (surveyNotSentResult.error) throw surveyNotSentResult.error;
    if (surveyLowResponseResult.error) throw surveyLowResponseResult.error;
    if (coordinatorDailyResult.error) throw coordinatorDailyResult.error;
    if (coordinatorWeeklyResult.error) throw coordinatorWeeklyResult.error;

    const tasks: NotificationTask[] = [];

    for (const candidate of parseUpcomingTrainingCandidates(upcomingResult.data)) {
      const startTime = candidate.startTime.slice(0, 5);
      const locationPart = candidate.fieldName ? `, ${candidate.fieldName}` : "";
      const planPart = candidate.planStatus === "ready"
        ? "Konspekt gotowy."
        : candidate.planStatus === "draft"
          ? "Konspekt jest jeszcze szkicem."
          : "Brak konspektu.";
      tasks.push({
        userId: candidate.userId,
        kind: "upcoming_training",
        refKey: candidate.trainingId,
        errorLabel: "Nie udało się obsłużyć przypomnienia o nadchodzącym treningu.",
        payload: {
          title: candidate.teamName ?? "Trening",
          body: `Dziś o ${startTime}${locationPart}. ${planPart}`,
          url: candidate.planStatus === "ready"
            ? `/trener/${candidate.trainingId}`
            : `/trener/${candidate.trainingId}/konspekt`,
          tag: `upcoming_training:${candidate.trainingId}`,
          renotify: false,
          timestamp: nowMs,
          lang: "pl",
        },
      });
    }

    for (const candidate of parseEvaluateCandidates(evaluateResult.data)) {
      tasks.push({
        userId: candidate.userId,
        kind: "evaluate_reminder",
        refKey: candidate.trainingId,
        errorLabel: "Nie udało się obsłużyć przypomnienia o ocenie.",
        payload: {
          title: candidate.teamName ?? "Trening",
          body: "Trening się skończył. Oceń skład.",
          url: `/trener/${candidate.trainingId}`,
          tag: `evaluate_reminder:${candidate.trainingId}`,
          renotify: false,
          timestamp: nowMs,
          lang: "pl",
        },
      });
    }

    for (const candidate of parseEvaluateFollowupCandidates(followupResult.data)) {
      tasks.push({
        userId: candidate.userId,
        kind: "evaluate_followup",
        refKey: candidate.refKey,
        errorLabel: "Nie udało się obsłużyć ponownego przypomnienia o ocenie.",
        payload: {
          title: candidate.teamName ?? "Trening",
          body: "Wczorajszy trening nadal nie jest oceniony.",
          url: `/trener/${candidate.trainingId}`,
          tag: `evaluate_followup:${candidate.refKey}`,
          renotify: false,
          timestamp: nowMs,
          lang: "pl",
        },
      });
    }

    for (const candidate of parsePlanCandidates(planResult.data)) {
      const planDescription = candidate.planStatus === "draft"
        ? "Konspekt jest jeszcze szkicem."
        : "Konspekt nie został jeszcze przygotowany.";
      tasks.push({
        userId: candidate.userId,
        kind: "plan_draft_reminder",
        refKey: candidate.trainingId,
        errorLabel: "Nie udało się obsłużyć przypomnienia o konspekcie.",
        payload: {
          title: candidate.teamName ?? "Jutrzejszy trening",
          body: `Jutro o ${candidate.startTime.slice(0, 5)}. ${planDescription}`,
          url: `/trener/${candidate.trainingId}/konspekt`,
          tag: `plan_draft_reminder:${candidate.trainingId}`,
          renotify: false,
          timestamp: nowMs,
          lang: "pl",
        },
      });
    }

    for (const candidate of parseSurveyNotSentCandidates(surveyNotSentResult.data)) {
      tasks.push({
        userId: candidate.userId,
        kind: "survey_not_sent",
        refKey: candidate.trainingId,
        errorLabel: "Nie udało się obsłużyć przypomnienia o ankiecie.",
        payload: {
          title: candidate.teamName ?? "Ankieta po treningu",
          body: "Ocena gotowa — nie wysłano jeszcze ankiet samopoczucia.",
          url: `/trener/${candidate.trainingId}`,
          tag: `survey_not_sent:${candidate.trainingId}`,
          renotify: false,
          timestamp: nowMs,
          lang: "pl",
        },
      });
    }

    for (const candidate of parseSurveyLowResponseCandidates(surveyLowResponseResult.data)) {
      const expiresLabel = formatWarsawTime(candidate.expiresAt);
      const expiryPart = expiresLabel ? ` (do ${expiresLabel})` : "";
      tasks.push({
        userId: candidate.userId,
        kind: "survey_low_response",
        refKey: candidate.trainingId,
        errorLabel: "Nie udało się obsłużyć przypomnienia o niskiej frekwencji ankiet.",
        payload: {
          title: candidate.teamName ?? "Ankieta po treningu",
          body: `Odpowiedziało ${candidate.answered}/${candidate.total}${expiryPart}.`,
          url: `/trener/${candidate.trainingId}`,
          tag: `survey_low_response:${candidate.trainingId}`,
          renotify: false,
          timestamp: nowMs,
          lang: "pl",
        },
      });
    }

    for (const candidate of parseCoordinatorDailyCandidates(coordinatorDailyResult.data)) {
      tasks.push({
        userId: candidate.userId,
        kind: "coordinator_daily",
        refKey: candidate.refKey,
        errorLabel: "Nie udało się obsłużyć podsumowania dnia.",
        payload: {
          title: "Podsumowanie dnia",
          body: buildCoordinatorDailyBody(candidate),
          url: "/koordynator",
          tag: `coordinator_daily:${candidate.refKey}`,
          renotify: false,
          timestamp: nowMs,
          lang: "pl",
        },
      });
    }

    for (const candidate of parseCoordinatorWeeklyCandidates(coordinatorWeeklyResult.data)) {
      tasks.push({
        userId: candidate.userId,
        kind: "coordinator_weekly",
        refKey: candidate.refKey,
        errorLabel: "Nie udało się obsłużyć podsumowania tygodnia.",
        payload: {
          title: "Podsumowanie tygodnia",
          body: "Otwórz panel koordynatora, aby sprawdzić przegląd klubu.",
          url: "/koordynator",
          tag: `coordinator_weekly:${candidate.refKey}`,
          renotify: false,
          timestamp: nowMs,
          lang: "pl",
        },
      });
    }

    const userIds = Array.from(new Set(tasks.map((task) => task.userId)));
    const dailyCountByUser = new Map<string, number>();

    if (userIds.length > 0) {
      const { data: todayLogs, error: todayLogsError } = await supabaseAdmin
        .from("notification_log")
        .select("user_id")
        .in("user_id", userIds)
        .neq("kind", "test")
        .gte("sent_at", dayStartUtc);

      if (todayLogsError) throw todayLogsError;

      for (const row of todayLogs ?? []) {
        if (typeof row.user_id !== "string") continue;
        dailyCountByUser.set(row.user_id, (dailyCountByUser.get(row.user_id) ?? 0) + 1);
      }
    }

    const allowedTasks: NotificationTask[] = [];
    for (const task of tasks) {
      const used = dailyCountByUser.get(task.userId) ?? 0;
      if (used >= DAILY_LIMIT_PER_USER) {
        skippedByDailyLimit += 1;
        continue;
      }
      dailyCountByUser.set(task.userId, used + 1);
      allowedTasks.push(task);
    }

    await runWithConcurrency(allowedTasks, SEND_CONCURRENCY, async (task) => {
      try {
        const outcome = await sendCandidate(
          task.userId,
          task.kind,
          task.refKey,
          task.payload,
        );
        if (outcome === "sent" && task.kind in sent) {
          sent[task.kind as ActiveNotificationKind] += 1;
        }
        if (outcome === "failed") hasFailures = true;
      } catch (error: unknown) {
        hasFailures = true;
        console.error(
          task.errorLabel,
          getErrorMessage(error, "Nieznany błąd"),
        );
      }
    });

    if (hasFailures) {
      return jsonResponse({ error: "Nie udało się obsłużyć wszystkich powiadomień." }, 500);
    }

    return jsonResponse({ sent, skippedByDailyLimit });
  } catch (error: unknown) {
    console.error(
      "Nie udało się uruchomić harmonogramu powiadomień.",
      getErrorMessage(error, "Nieznany błąd"),
    );
    return jsonResponse({ error: "Nie udało się uruchomić harmonogramu powiadomień." }, 500);
  }
}
