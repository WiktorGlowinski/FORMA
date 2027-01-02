import "server-only";

import { AI_PROVIDER } from "@/lib/ai/config";
import { requestAzureJson } from "@/lib/ai/azure";
import { requestGeminiJson } from "@/lib/ai/gemini";
import { dispatchAiJson } from "@/lib/ai/provider-dispatch";
import { recordAppEvent } from "@/lib/app-events";
import type { RequestAiJsonOptions } from "@/lib/ai/types";

export async function requestAiJson(options: RequestAiJsonOptions): Promise<string> {
  const startedAt = Date.now();
  let tokensIn: number | null = null;
  let tokensOut: number | null = null;
  const source = options.source ?? "requestAiJson";

  try {
    const response = await dispatchAiJson(
      AI_PROVIDER,
      options,
      (requestOptions) => requestAzureJson(requestOptions, (usage) => {
        tokensIn = usage.tokensIn;
        tokensOut = usage.tokensOut;
      }),
      requestGeminiJson,
      process.env.AI_DRY_RUN === "1"
    );
    await recordAppEvent({
      kind: "ai_call",
      source,
      durationMs: Date.now() - startedAt,
      tokensIn,
      tokensOut,
    });
    return response;
  } catch (error: unknown) {
    await recordAppEvent({
      kind: "ai_error",
      source,
      durationMs: Date.now() - startedAt,
      message: "Nie udało się uzyskać odpowiedzi usługi AI.",
    });
    throw error;
  }
}
