import "server-only";

import { supabaseAdmin } from "@/lib/supabase-admin";

export type AppEventKind = "ai_call" | "ai_error" | "ai_fallback" | "server_error";

export interface AppEventInput {
  kind: AppEventKind;
  source: string;
  clubId?: string | null;
  durationMs?: number | null;
  tokensIn?: number | null;
  tokensOut?: number | null;
  message?: string | null;
}

export async function recordAppEvent(event: AppEventInput): Promise<void> {
  try {
    await supabaseAdmin.from("app_events").insert({
      kind: event.kind,
      source: event.source.slice(0, 100),
      club_id: event.clubId ?? null,
      duration_ms: event.durationMs ?? null,
      tokens_in: event.tokensIn ?? null,
      tokens_out: event.tokensOut ?? null,
      message: event.message?.slice(0, 300) ?? null,
    });
  } catch {
    return;
  }
}
