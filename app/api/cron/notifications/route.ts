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
    const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const { error: cleanupError } = await supabaseAdmin
      .from("notification_log")
      .delete()
      .lt("sent_at", cutoff);
    if (cleanupError) throw cleanupError;

    const [evaluateResult, planResult, readinessResult] = await Promise.all([
      supabaseAdmin.rpc("get_evaluate_reminder_candidates", {}),
      supabaseAdmin.rpc("get_plan_draft_reminder_candidates", {}),
      supabaseAdmin.rpc("get_readiness_digest_candidates", {}),
    ]);
    if (evaluateResult.error) throw evaluateResult.error;
    if (planResult.error) throw planResult.error;
    if (readinessResult.error) throw readinessResult.error;

    for (const candidate of parseEvaluateCandidates(evaluateResult.data)) {
      try {
        const outcome = await sendCandidate(
          candidate.userId,
          "evaluate_reminder",
          candidate.trainingId,
          {
            title: candidate.teamName ?? "Trening",
            body: "Trening się skończył. Oceń skład.",
            url: `/trener/${candidate.trainingId}`,
            tag: `evaluate_reminder:${candidate.trainingId}`,
            renotify: false,
            timestamp: Date.now(),
            lang: "pl",
          },
        );
        if (outcome === "sent") sent.evaluate_reminder += 1;
        if (outcome === "failed") hasFailures = true;
      } catch (error: unknown) {
        hasFailures = true;
        console.error(
          "Nie udało się obsłużyć przypomnienia o ocenie.",
          getErrorMessage(error, "Nieznany błąd"),
        );
      }
    }

    for (const candidate of parsePlanCandidates(planResult.data)) {
      try {
        const planDescription = candidate.planStatus === "draft"
          ? "Konspekt jest jeszcze szkicem."
          : "Konspekt nie został jeszcze przygotowany.";
        const outcome = await sendCandidate(
          candidate.userId,
          "plan_draft_reminder",
          candidate.trainingId,
          {
            title: candidate.teamName ?? "Jutrzejszy trening",
            body: `Jutro o ${candidate.startTime.slice(0, 5)}. ${planDescription}`,
            url: `/trener/${candidate.trainingId}/konspekt`,
            tag: `plan_draft_reminder:${candidate.trainingId}`,
            renotify: false,
            timestamp: Date.now(),
            lang: "pl",
          },
        );
        if (outcome === "sent") sent.plan_draft_reminder += 1;
        if (outcome === "failed") hasFailures = true;
      } catch (error: unknown) {
        hasFailures = true;
        console.error(
          "Nie udało się obsłużyć przypomnienia o konspekcie.",
          getErrorMessage(error, "Nieznany błąd"),
        );
      }
    }

    for (const candidate of parseReadinessCandidates(readinessResult.data)) {
      try {
        const outcome = await sendCandidate(
          candidate.userId,
          "readiness_digest",
          candidate.refKey,
          {
            title: "Gotowość dokumentacji",
            body: `${candidate.missingCount} treningów bez gotowego konspektu.`,
            url: "/koordynator",
            tag: `readiness_digest:${candidate.refKey}`,
            renotify: false,
            timestamp: Date.now(),
            lang: "pl",
          },
        );
        if (outcome === "sent") sent.readiness_digest += 1;
        if (outcome === "failed") hasFailures = true;
      } catch (error: unknown) {
        hasFailures = true;
        console.error(
          "Nie udało się obsłużyć podsumowania gotowości.",
          getErrorMessage(error, "Nieznany błąd"),
        );
      }
    }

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
