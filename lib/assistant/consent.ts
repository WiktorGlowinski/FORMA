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
  "Asystent AI korzysta z usługi Azure OpenAI firmy Microsoft. Dane są przechowywane w Unii Europejskiej, a samo generowanie odpowiedzi może odbywać się w centrach danych Microsoftu poza UE. Treści nie są używane do trenowania modeli. Imiona i nazwiska zawodników są przed wysłaniem zastępowane znacznikami.";

export const AI_DISABLED_FALLBACK_REPLY =
  "Działam teraz w trybie podstawowym, bez AI. Mogę wykonać szybkie komendy (ikona żarówki) albo odpowiedzieć na podstawowe pytania o działanie FORMY.";
