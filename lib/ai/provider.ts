import "server-only";

import { AI_PROVIDER } from "@/lib/ai/config";
import { requestAzureJson } from "@/lib/ai/azure";
import { requestGeminiJson } from "@/lib/ai/gemini";
import { dispatchAiJson } from "@/lib/ai/provider-dispatch";
import type { RequestAiJsonOptions } from "@/lib/ai/types";

export async function requestAiJson(options: RequestAiJsonOptions): Promise<string> {
  return dispatchAiJson(
    AI_PROVIDER,
    options,
    requestAzureJson,
    requestGeminiJson,
    process.env.AI_DRY_RUN === "1"
  );
}
