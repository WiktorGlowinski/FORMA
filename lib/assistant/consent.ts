export const AI_CONSENT_VERSION = 1;

export type AiConsentDecision = "accepted" | "declined";

export interface AiConsentState {
  decision: AiConsentDecision | null;
  version: number | null;
  at: string | null;
}

export interface AiConsentProfileLike {
  ai_consent_decision?: string | null;
  ai_consent_version?: number | null;
  ai_consent_at?: string | null;
}

export function isAiConsentDecision(value: unknown): value is AiConsentDecision {
  return value === "accepted" || value === "declined";
}

export function getAiConsent(
  profile: AiConsentProfileLike | null | undefined
): AiConsentState {
  const rawDecision = profile?.ai_consent_decision ?? null;
  const rawVersion = profile?.ai_consent_version ?? null;
  const rawAt = profile?.ai_consent_at ?? null;

  return {
    decision: isAiConsentDecision(rawDecision) ? rawDecision : null,
    version: typeof rawVersion === "number" && Number.isInteger(rawVersion) ? rawVersion : null,
    at: typeof rawAt === "string" ? rawAt : null,
  };
}

export function hasValidAiConsent(
  profile: AiConsentProfileLike | null | undefined,
  consentRequired = true
): boolean {
  if (!consentRequired) return true;
  const consent = getAiConsent(profile);
  return consent.decision === "accepted" && consent.version === AI_CONSENT_VERSION;
}

export function needsAiConsentPrompt(consent: AiConsentState): boolean {
  return consent.decision === null || consent.version !== AI_CONSENT_VERSION;
}

export const AI_CONSENT_TEXT =
  "Asystent FORMA korzysta z Google Gemini jako modelu AI. Akceptując zgodę, jesteś świadomy, że treści przekazywane asystentowi mogą zostać wykorzystane do ulepszania modeli. Unikaj podawania poufnych danych, jeśli nie chcesz, żeby zostały wykorzystane.";

export const AI_DISABLED_FALLBACK_REPLY =
  "Działam teraz w trybie podstawowym, bez AI. Mogę wykonać szybkie komendy (ikona żarówki) albo odpowiedzieć na podstawowe pytania o działanie FORMY. Aby zapytać o inne tematy, włącz zgodę na Gemini w menu asystenta.";
