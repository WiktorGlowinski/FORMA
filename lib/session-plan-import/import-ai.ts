import {
  hasValidAiConsent,
  type AiConsentProfileLike,
} from "@/lib/assistant/consent";
import type { AiContentMessage } from "@/lib/ai/types";
import { AiUnavailableError } from "@/lib/ai/errors";
import {
  AI_CONSENT_REQUIRED_ERROR,
  AI_IMPORT_ALLOWED_MIME_TYPES,
  AI_IMPORT_MAX_IMAGES,
  AI_IMPORT_MAX_IMAGE_BASE64_LENGTH,
  AI_IMPORT_MAX_TEXT_LENGTH,
  AI_IMPORT_UNAVAILABLE_ERROR,
  buildAiImportSystemInstruction,
  validateAiImportedSessionPlan,
  type AiImportImageMimeType,
  type AiImportedSessionPlan,
  type ImportSessionPlanWithAiInput,
} from "@/lib/session-plan-import/validate-ai";

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

function isAllowedMimeType(value: unknown): value is AiImportImageMimeType {
  return (
    typeof value === "string" &&
    (AI_IMPORT_ALLOWED_MIME_TYPES as readonly string[]).includes(value)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type SessionPlanAiImportResult =
  | { success: true; data: AiImportedSessionPlan }
  | { success: false; error: string };

export interface RunSessionPlanAiImportParams {
  consentProfile: AiConsentProfileLike | null | undefined;
  input: unknown;
  consentRequired?: boolean;
  requestJson: (options: {
    systemInstruction: string;
    contents: AiContentMessage[];
    temperature?: number;
    maxOutputTokens?: number;
    dryRunJson?: string;
  }) => Promise<string>;
}

function validateInput(
  input: unknown
): { success: true; data: ImportSessionPlanWithAiInput } | { success: false; error: string } {
  if (!isRecord(input)) {
    return { success: false, error: "Nieprawidłowe dane wejściowe." };
  }

  if (input.mode === "text") {
    if (typeof input.text !== "string") {
      return { success: false, error: "Brak tekstu do uporządkowania." };
    }
    const trimmed = input.text.trim();
    if (!trimmed) {
      return { success: false, error: "Brak tekstu do uporządkowania." };
    }
    if (trimmed.length > AI_IMPORT_MAX_TEXT_LENGTH) {
      return {
        success: false,
        error: `Tekst przekracza maksymalną długość ${AI_IMPORT_MAX_TEXT_LENGTH} znaków.`,
      };
    }
    return { success: true, data: { mode: "text", text: trimmed } };
  }

  if (input.mode === "images") {
    if (!Array.isArray(input.images) || input.images.length === 0) {
      return { success: false, error: "Dodaj co najmniej jedno zdjęcie lub stronę PDF." };
    }
    if (input.images.length > AI_IMPORT_MAX_IMAGES) {
      return {
        success: false,
        error: `Możesz wysłać maksymalnie ${AI_IMPORT_MAX_IMAGES} strony naraz.`,
      };
    }
    const images: Array<{ mimeType: AiImportImageMimeType; dataBase64: string }> = [];
    for (const rawImage of input.images) {
      if (!isRecord(rawImage) || !isAllowedMimeType(rawImage.mimeType)) {
        return {
          success: false,
          error: "Obsługiwane formaty obrazów to JPEG, WebP i PNG.",
        };
      }
      if (typeof rawImage.dataBase64 !== "string") {
        return { success: false, error: "Nieprawidłowe dane obrazu." };
      }
      const cleaned = rawImage.dataBase64.replace(/\s+/g, "");
      if (
        cleaned.length === 0 ||
        cleaned.length > AI_IMPORT_MAX_IMAGE_BASE64_LENGTH ||
        !BASE64_PATTERN.test(cleaned)
      ) {
        return {
          success: false,
          error: "Obraz jest uszkodzony albo przekracza dopuszczalny rozmiar.",
        };
      }
      images.push({ mimeType: rawImage.mimeType, dataBase64: cleaned });
    }
    return { success: true, data: { mode: "images", images } };
  }

  return { success: false, error: "Nieprawidłowy tryb importu AI." };
}

/**
 * Uruchamia porządkowanie konspektu przez skonfigurowanego dostawcę AI.
 * Najpierw weryfikuje wymóg zgody — bez niej dostawca AI nie jest wywoływany.
 * Nie loguje treści dokumentu ani obrazów.
 */
export async function runSessionPlanAiImport({
  consentProfile,
  input,
  consentRequired = true,
  requestJson,
}: RunSessionPlanAiImportParams): Promise<SessionPlanAiImportResult> {
  if (!hasValidAiConsent(consentProfile, consentRequired)) {
    return { success: false, error: AI_CONSENT_REQUIRED_ERROR };
  }

  const validatedInput = validateInput(input);
  if (!validatedInput.success) return validatedInput;

  const contents: AiContentMessage[] =
    validatedInput.data.mode === "text"
      ? [
          {
            role: "user",
            parts: [{ text: validatedInput.data.text }],
          },
        ]
      : [
          {
            role: "user",
            parts: [
              {
                text: "Przepisz i uporządkuj treść konspektu z dołączonych stron do podanego schematu JSON.",
              },
              ...validatedInput.data.images.map((image) => ({
                inlineData: {
                  mimeType: image.mimeType,
                  data: image.dataBase64,
                },
              })),
            ],
          },
        ];

  let rawJson: string;
  try {
    rawJson = await requestJson({
      systemInstruction: buildAiImportSystemInstruction(),
      contents,
      temperature: 0.1,
      maxOutputTokens: 4096,
      dryRunJson: JSON.stringify({
        topic: null,
        goal: null,
        gameObjective: null,
        gamePrinciples: null,
        actions: null,
        sessionNumber: null,
        playerCount: null,
        ageGroup: null,
        equipmentItems: [],
        equipmentOther: null,
        notes: null,
        blocks: [],
        unassignedText: "",
        warnings: ["[AI_DRY_RUN] Wywołanie modelu zostało zasymulowane."],
      }),
    });
  } catch (error: unknown) {
    if (error instanceof AiUnavailableError) {
      return { success: false, error: AI_IMPORT_UNAVAILABLE_ERROR };
    }
    throw error;
  }

  return validateAiImportedSessionPlan(rawJson);
}
