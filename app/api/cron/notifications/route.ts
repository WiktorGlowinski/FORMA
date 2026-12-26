import { timingSafeEqual } from "node:crypto";
import { getErrorMessage } from "@/lib/error-message";
import { sendPushToUser, type PushNotificationKind, type PushPayload } from "@/lib/push";
import { supabaseAdmin } from "@/lib/supabase-admin";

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

type ReadinessCandidate = {
  userId: string;
  missingCount: number;
  refKey: string;
};

type SentCounts = {
  evaluate_reminder: number;
  plan_draft_reminder: number;
  readiness_digest: number;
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

function parseReadinessCandidates(value: unknown): ReadinessCandidate[] {
  if (!Array.isArray(value)) throw new Error("Nieprawidłowa odpowiedź selektora gotowości.");
  return value.map((row) => {
    if (
      !isRecord(row)
      || typeof row.user_id !== "string"
      || typeof row.missing_count !== "number"
      || typeof row.ref_key !== "string"
    ) {
      throw new Error("Nieprawidłowa odpowiedź selektora gotowości.");
    }
    return {
      userId: row.user_id,
      missingCount: row.missing_count,
      refKey: row.ref_key,
    };
  });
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

const SEND_CONCURRENCY = 5;

type NotificationTask = {
  userId: string;
  kind: Exclude<PushNotificationKind, "test">;
  refKey: string;
  payload: PushPayload;
  errorLabel: string;
};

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
    evaluate_reminder: 0,
    plan_draft_reminder: 0,
    readiness_digest: 0,
  };
  let hasFailures = false;

  try {
    const nowMs = Date.now();
    const cutoff = new Date(nowMs - 90 * 24 * 60 * 60 * 1000).toISOString();
    const [cleanupResult, evaluateResult, planResult, readinessResult] = await Promise.all([
      supabaseAdmin
        .from("notification_log")
        .delete()
        .lt("sent_at", cutoff),
      supabaseAdmin.rpc("get_evaluate_reminder_candidates", {}),
      supabaseAdmin.rpc("get_plan_draft_reminder_candidates", {}),
      supabaseAdmin.rpc("get_readiness_digest_candidates", {}),
    ]);
    if (cleanupResult.error) throw cleanupResult.error;
    if (evaluateResult.error) throw evaluateResult.error;
    if (planResult.error) throw planResult.error;
    if (readinessResult.error) throw readinessResult.error;

    const tasks: NotificationTask[] = [];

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

    for (const candidate of parseReadinessCandidates(readinessResult.data)) {
      tasks.push({
        userId: candidate.userId,
        kind: "readiness_digest",
        refKey: candidate.refKey,
        errorLabel: "Nie udało się obsłużyć podsumowania gotowości.",
        payload: {
          title: "Gotowość dokumentacji",
          body: `${candidate.missingCount} treningów bez gotowego konspektu.`,
          url: "/koordynator",
          tag: `readiness_digest:${candidate.refKey}`,
          renotify: false,
          timestamp: nowMs,
          lang: "pl",
        },
      });
    }

    await runWithConcurrency(tasks, SEND_CONCURRENCY, async (task) => {
      try {
        const outcome = await sendCandidate(
          task.userId,
          task.kind,
          task.refKey,
          task.payload,
        );
        if (outcome === "sent") sent[task.kind] += 1;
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

    return jsonResponse({ sent });
  } catch (error: unknown) {
    console.error(
      "Nie udało się uruchomić harmonogramu powiadomień.",
      getErrorMessage(error, "Nieznany błąd"),
    );
    return jsonResponse({ error: "Nie udało się uruchomić harmonogramu powiadomień." }, 500);
  }
}
