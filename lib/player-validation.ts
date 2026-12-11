export const MIN_BIRTH_YEAR = 1940;
export const MAX_BIRTH_YEAR = new Date().getFullYear();
export const JERSEY_MIN = 1;
export const JERSEY_MAX = 99;
export const NAME_MAX_LENGTH = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validatePlayerRecord(record: unknown): string[] {
  if (!isRecord(record)) return ["Dane zawodnika są nieprawidłowe."];

  const errors: string[] = [];
  const firstName = typeof record.firstName === "string" ? record.firstName.trim() : "";
  const lastName = typeof record.lastName === "string" ? record.lastName.trim() : "";

  if (!firstName) errors.push("Imię jest wymagane.");
  else if (firstName.length > NAME_MAX_LENGTH) errors.push(`Imię może mieć maksymalnie ${NAME_MAX_LENGTH} znaków.`);

  if (!lastName) errors.push("Nazwisko jest wymagane.");
  else if (lastName.length > NAME_MAX_LENGTH) errors.push(`Nazwisko może mieć maksymalnie ${NAME_MAX_LENGTH} znaków.`);

  const birthYearIsStrict =
    (typeof record.birthYear === "string" && /^\d{4}$/.test(record.birthYear)) ||
    (typeof record.birthYear === "number" && Number.isInteger(record.birthYear));
  const birthYear = typeof record.birthYear === "number" ? record.birthYear : Number(record.birthYear);
  if (!birthYearIsStrict || birthYear < MIN_BIRTH_YEAR || birthYear > MAX_BIRTH_YEAR) {
    errors.push(`Rocznik musi być z zakresu ${MIN_BIRTH_YEAR}–${MAX_BIRTH_YEAR}.`);
  }

  const jerseyValue = record.jerseyNumber;
  const jerseyIsEmpty =
    jerseyValue === undefined ||
    jerseyValue === null ||
    (typeof jerseyValue === "string" && jerseyValue.trim() === "");
  if (!jerseyIsEmpty) {
    const jerseyNumberIsStrict =
      (typeof jerseyValue === "string" && /^\d{1,2}$/.test(jerseyValue)) ||
      (typeof jerseyValue === "number" && Number.isInteger(jerseyValue));
    const jerseyNumber = typeof jerseyValue === "number" ? jerseyValue : Number(jerseyValue);
    if (!jerseyNumberIsStrict || jerseyNumber < JERSEY_MIN || jerseyNumber > JERSEY_MAX) {
      errors.push(`Numer na koszulce musi być liczbą całkowitą od ${JERSEY_MIN} do ${JERSEY_MAX}.`);
    }
  }

  return errors;
}
