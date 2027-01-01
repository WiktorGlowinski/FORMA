import type { RequestAiJsonOptions } from "@/lib/ai/types";

type AiRequest = (options: RequestAiJsonOptions) => Promise<string>;

export async function dispatchAiJson(
  provider: "azure" | "gemini",
  options: RequestAiJsonOptions,
  requestAzure: AiRequest,
  requestGemini: AiRequest,
  dryRun: boolean
): Promise<string> {
  if (dryRun) {
    return (
      options.dryRunJson ??
      JSON.stringify({
        reply: "[AI_DRY_RUN] Wywołanie modelu zostało zasymulowane.",
        action: "none",
        data: {},
      })
    );
  }
  return provider === "azure" ? requestAzure(options) : requestGemini(options);
}
