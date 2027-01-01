import "server-only";

import { AI_PROVIDER } from "@/lib/ai/config";
import { AiUnavailableError } from "@/lib/ai/errors";
import { requestGeminiJson } from "@/lib/ai/gemini";
import type { RequestAiJsonOptions } from "@/lib/ai/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getAzureConfiguration() {
  const endpoint = process.env.AZURE_OPENAI_ENDPOINT?.trim().replace(/\/+$/, "");
  const apiKey = process.env.AZURE_OPENAI_API_KEY?.trim();
  const deployment = process.env.AZURE_OPENAI_DEPLOYMENT?.trim();
  const apiVersion = process.env.AZURE_OPENAI_API_VERSION?.trim();
  if (!endpoint || !apiKey || !deployment || !apiVersion) {
    throw new Error(
      "Asystent AI nie jest skonfigurowany. Ustaw AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_API_KEY, AZURE_OPENAI_DEPLOYMENT i AZURE_OPENAI_API_VERSION."
    );
  }
  return { endpoint, apiKey, deployment, apiVersion };
}

function isDisabledSubscription(responseBody: string): boolean {
  const message = responseBody.toLocaleLowerCase("en-US");
  return message.includes("subscription is disabled") || message.includes("disabled subscription");
}

async function requestAzureJson({
  systemInstruction,
  contents,
  temperature,
  maxOutputTokens,
}: RequestAiJsonOptions): Promise<string> {
  const { endpoint, apiKey, deployment, apiVersion } = getAzureConfiguration();
  const messages = [
    { role: "system", content: systemInstruction },
    ...contents.map((message) => ({
      role: message.role === "model" ? "assistant" : "user",
      content: message.parts.map((part) =>
        "text" in part
          ? { type: "text", text: part.text }
          : {
              type: "image_url",
              image_url: {
                url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`,
              },
            }
      ),
    })),
  ];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  try {
    const response = await fetch(
      `${endpoint}/openai/deployments/${encodeURIComponent(deployment)}/chat/completions?api-version=${encodeURIComponent(apiVersion)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": apiKey,
        },
        body: JSON.stringify({
          messages,
          response_format: { type: "json_object" },
          temperature: temperature ?? 0.1,
          max_tokens: maxOutputTokens ?? 4096,
        }),
        signal: controller.signal,
      }
    );

    const responseText = await response.text();
    if (!response.ok) {
      if (response.status === 429 || response.status >= 500 || isDisabledSubscription(responseText)) {
        throw new AiUnavailableError();
      }
      if (response.status === 401 || response.status === 403) {
        throw new Error("Klucz Azure OpenAI jest nieprawidłowy");
      }
      throw new Error(`Azure OpenAI zwrócił błąd HTTP ${response.status}.`);
    }

    let responseBody: unknown;
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      throw new Error("Azure OpenAI zwrócił odpowiedź w nieoczekiwanym formacie.");
    }
    if (!isRecord(responseBody) || !Array.isArray(responseBody.choices)) {
      throw new Error("Azure OpenAI zwrócił odpowiedź w nieoczekiwanym formacie.");
    }
    const firstChoice = responseBody.choices[0];
    if (!isRecord(firstChoice) || !isRecord(firstChoice.message) || typeof firstChoice.message.content !== "string") {
      throw new Error("Azure OpenAI nie zwrócił treści odpowiedzi.");
    }
    return firstChoice.message.content;
  } catch (error: unknown) {
    if (error instanceof AiUnavailableError) throw error;
    if (
      error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError")
    ) {
      throw new AiUnavailableError();
    }
    if (error instanceof TypeError) {
      throw new AiUnavailableError();
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function requestAiJson(options: RequestAiJsonOptions): Promise<string> {
  if (process.env.AI_DRY_RUN === "1") {
    return (
      options.dryRunJson ??
      JSON.stringify({
        reply: "[AI_DRY_RUN] Wywołanie modelu zostało zasymulowane.",
        action: "none",
        data: {},
      })
    );
  }
  const providers = {
    azure: requestAzureJson,
    gemini: requestGeminiJson,
  };
  return providers[AI_PROVIDER](options);
}
