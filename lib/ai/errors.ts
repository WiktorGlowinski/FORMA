export class AiUnavailableError extends Error {
  constructor(message = "Usługa AI jest chwilowo niedostępna.") {
    super(message);
    this.name = "AiUnavailableError";
  }
}

export const ASSISTANT_TIMEOUT_REPLY =
  "Asystent nie zdążył odpowiedzieć. Spróbuj krótszej listy, np. do 10 zawodników naraz.";

export const AI_UNAVAILABLE_FALLBACK_REPLY =
  "Asystent AI jest chwilowo niedostępny, odpowiadam w trybie podstawowym.";
