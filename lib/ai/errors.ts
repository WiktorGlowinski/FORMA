export class AiUnavailableError extends Error {
  constructor(message = "Usługa AI jest chwilowo niedostępna.") {
    super(message);
    this.name = "AiUnavailableError";
  }
}

export const ASSISTANT_TIMEOUT_REPLY =
  "Asystent nie zdążył odpowiedzieć. Spróbuj krótszej listy, np. do 10 zawodników naraz.";
