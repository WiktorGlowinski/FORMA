import "server-only";

import { ASSISTANT_TIMEOUT_REPLY } from "@/lib/ai/errors";
import type { RequestAiJsonOptions } from "@/lib/ai/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAssistantTimeoutError(error: unknown): boolean {
  return isRecord(error) && (error.name === "TimeoutError" || error.name === "AbortError");
}

function getGeminiApiKey() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Asystent AI nie jest skonfigurowany. Dodaj GEMINI_API_KEY w konfiguracji serwera."
    );
  }
  return apiKey;
}

export async function requestGeminiJson({
  systemInstruction,
  contents,
  temperature = 0.1,
  maxOutputTokens = 4096,
  dryRunJson,
}: RequestAiJsonOptions): Promise<string> {
  if (process.env.AI_DRY_RUN === "1") {
    return (
      dryRunJson ??
      JSON.stringify({
        reply: "[AI_DRY_RUN] Wywołanie modelu zostało zasymulowane.",
        action: "none",
        data: {},
      })
    );
  }
  const configuredModel = process.env.GEMINI_MODEL?.trim();
  const models = Array.from(
    new Set(
      [
        configuredModel,
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.1-flash-lite",
      ].filter((model): model is string => Boolean(model))
    )
  );

  const apiKey = getGeminiApiKey();
  let response: Response | null = null;
  let timedOutModels = 0;
  let lastProviderError = "";
  for (const model of models) {
    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
            generationConfig: {
              responseMimeType: "application/json",
              temperature,
              maxOutputTokens,
              ...(model.startsWith("gemini-3.") ? { thinkingConfig: { thinkingLevel: "minimal" } } : {}),
            },
          }),
          signal: AbortSignal.timeout(25000),
        }
      );
    } catch (error: unknown) {
      if (isAssistantTimeoutError(error)) {
        timedOutModels++;
        console.error("Gemini request timed out:", { model, error });
        continue;
      }
      console.error("Gemini request failed:", { model, error });
      throw new Error("Usługa AI chwilowo nie odpowiada. Spróbuj ponownie za chwilę.");
    }

    if (response.ok) break;
    const errorBody = await response.text();
    lastProviderError = errorBody.slice(0, 300);
    console.error("Gemini API returned an error:", {
      model,
      status: response.status,
      body: lastProviderError,
    });
    if (![404, 429, 500, 502, 503, 504].includes(response.status)) break;
  }

  if (timedOutModels === models.length) {
    throw new Error(ASSISTANT_TIMEOUT_REPLY);
  }

  if (!response?.ok) {
    if (response?.status === 429) {
      throw new Error("Asystent AI chwilowo osiągnął limit zapytań. Spróbuj ponownie za chwilę.");
    }
    if (response?.status === 401 || response?.status === 403) {
      throw new Error("Klucz GEMINI_API_KEY jest nieprawidłowy albo nie ma dostępu do Gemini API.");
    }
    throw new Error("Usługa AI chwilowo nie odpowiada. Sprawdź GEMINI_API_KEY i GEMINI_MODEL w konfiguracji serwera.");
  }

  const responseBody: unknown = await response.json();
  if (!isRecord(responseBody) || !Array.isArray(responseBody.candidates)) {
    throw new Error("Usługa AI zwróciła odpowiedź w nieoczekiwanym formacie.");
  }
  const candidate = responseBody.candidates[0];
  if (!isRecord(candidate) || !isRecord(candidate.content) || !Array.isArray(candidate.content.parts)) {
    throw new Error("Usługa AI nie zwróciła treści odpowiedzi.");
  }
  const textPart = candidate.content.parts.find(
    (part): part is { text: string } => isRecord(part) && typeof part.text === "string"
  );
  if (!textPart) throw new Error("Usługa AI zwróciła pustą odpowiedź.");

  return textPart.text;
}
