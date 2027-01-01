import "server-only";

// Pilotaż korzysta wyłącznie z Azure OpenAI; ustawienie "gemini" przywraca poprzedniego dostawcę.
export const AI_PROVIDER = "azure" as const;

// Zgoda pozostaje w kodzie; ustawienie true przywraca okno i wymóg zapisanej zgody.
export const AI_CONSENT_REQUIRED = false;
