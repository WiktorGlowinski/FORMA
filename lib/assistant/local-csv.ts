import type { CsvPlayerRecord } from "@/app/actions/admin";
import { parseRosterText, type RosterDraft } from "@/lib/roster-parser";

export interface LocalCsvGeneration {
  reply: string;
  csvRecords?: CsvPlayerRecord[];
}

const CSV_REQUEST_PATTERN = /\bcsv\b/i;
const PLAYER_NAME_START_PATTERN =
  /^[\p{L}][\p{L}'’.-]*\s+[\p{L}][\p{L}'’.-]*(?:\s|$)/u;
const NON_PLAYER_START_PATTERN =
  /^(?:rodzic\w*|opiekun\w*|mama|tata|nr|numer\w*|telefon|tel\.?|email)\b/i;

export function isCsvGenerationRequest(message: string): boolean {
  return CSV_REQUEST_PATTERN.test(message);
}

function normalizeCsvRosterInput(message: string): string {
  let text = message.trim();
  const colonIndex = text.indexOf(":");
  if (
    colonIndex >= 0 &&
    colonIndex < 120 &&
    /\b(?:csv|plik)\b/i.test(text.slice(0, colonIndex))
  ) {
    text = text.slice(colonIndex + 1).trim();
  } else {
    const requestPrefix = text.match(
      /^(?:(?:zrób|zrob)\s+(?:mi\s+)?|przygotuj\s+|wygeneruj\s+|utwórz\s+|stwórz\s+)(?:mi\s+)?(?:plik\s+)?csv\b\s*:?\s*/iu
    );
    if (requestPrefix) text = text.slice(requestPrefix[0].length).trim();
  }

  const rows: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    let currentRow = "";
    for (const rawPart of rawLine.split(",")) {
      const part = rawPart.trim();
      if (!part) continue;
      const startsNewPlayer =
        PLAYER_NAME_START_PATTERN.test(part) &&
        !NON_PLAYER_START_PATTERN.test(part);
      if (startsNewPlayer && currentRow) {
        rows.push(currentRow);
        currentRow = part;
      } else {
        currentRow = currentRow ? `${currentRow} ${part}` : part;
      }
    }
    if (currentRow) rows.push(currentRow);
  }

  return rows
    .map((row) =>
      row
        .replace(/\bma\s+(?=\d{1,2}\s*(?:lat|lata|l\.|rok)\b)/i, " ")
        .replace(/\bnumer(?:u)?\s*(?=\d{1,2}\b)/i, "nr ")
    )
    .join("\n");
}

function hasPlayerName(row: RosterDraft): boolean {
  return Boolean(row.firstName.value.trim() && row.lastName.value.trim());
}

function getPlayerName(row: RosterDraft): string {
  return `${row.firstName.value.trim()} ${row.lastName.value.trim()}`;
}

function yearFromRow(row: RosterDraft, currentYear: number): number | null {
  const value = row.birthYear.value.trim();
  if (!/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= 1940 && year <= currentYear ? year : null;
}

function jerseyNumberFromRow(row: RosterDraft): number | null {
  const value = row.jerseyNumber.value.trim();
  if (!value) return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 99 ? number : null;
}

function ageEstimateNote(rows: RosterDraft[], currentYear: number): string {
  const estimates = rows
    .filter((row) => row.birthYear.confidence === "guess" && yearFromRow(row, currentYear) !== null)
    .map((row) => ({ name: getPlayerName(row), year: yearFromRow(row, currentYear) }));

  if (estimates.length === 1) {
    const [estimate] = estimates;
    return `Rocznik ${estimate.name} policzyłem z wieku (${estimate.year}) — sprawdź przed importem.`;
  }
  if (estimates.length > 1) {
    const names = estimates.map(({ name, year }) => `${name} (${year})`);
    const list = names.length === 2
      ? `${names[0]} i ${names[1]}`
      : `${names.slice(0, -1).join(", ")} i ${names[names.length - 1]}`;
    return `Roczniki ${list} policzyłem z wieku — sprawdź przed importem.`;
  }
  return "";
}

export function buildLocalCsvGeneration(
  message: string,
  currentYear: number
): LocalCsvGeneration | null {
  if (!isCsvGenerationRequest(message)) return null;

  const parsed = parseRosterText(normalizeCsvRosterInput(message), {
    currentYear,
    nameOrder: "auto",
  });
  const recognizedRows = parsed.rows.filter(hasPlayerName);
  if (recognizedRows.length === 0) return null;

  const completeRows = recognizedRows.flatMap((row) => {
    const birthYear = yearFromRow(row, currentYear);
    return birthYear === null ? [] : [{ row, birthYear }];
  });
  const csvRecords: CsvPlayerRecord[] = completeRows.map(({ row, birthYear }) => ({
    firstName: row.firstName.value.trim(),
    lastName: row.lastName.value.trim(),
    birthYear,
    jerseyNumber: jerseyNumberFromRow(row),
    ...(row.phone.value ? { phone: row.phone.value } : {}),
    ...(row.email.value ? { email: row.email.value } : {}),
    ...(row.parentName.value ? { parentName: row.parentName.value } : {}),
    ...(row.parentPhone.value ? { parentPhone: row.parentPhone.value } : {}),
    ...(row.parentEmail.value ? { parentEmail: row.parentEmail.value } : {}),
  }));
  const omittedRows = recognizedRows.filter((row) => yearFromRow(row, currentYear) === null);

  const replyParts = [
    csvRecords.length > 0
      ? `Przygotowałem plik CSV dla ${csvRecords.length} zawodników (separator średnik, gotowy do importu w zakładce „Gracze”). Przejrzyj podgląd i kliknij „Pobierz CSV”.`
      : "Nie przygotowałem pliku CSV, bo rozpoznanym zawodnikom brakuje rocznika lub wieku.",
  ];
  const estimateNote = ageEstimateNote(
    completeRows.map(({ row }) => row),
    currentYear
  );
  if (estimateNote) replyParts.push(estimateNote);
  if (omittedRows.length > 0) {
    const omittedNames = omittedRows.map(getPlayerName);
    const list = omittedNames.length === 1
      ? omittedNames[0]
      : `${omittedNames.slice(0, -1).join(", ")} i ${omittedNames[omittedNames.length - 1]}`;
    replyParts.push(`Pominąłem: ${list}. Podaj ich roczniki, aby dodać ich do CSV.`);
  }

  return {
    reply: replyParts.join(" "),
    ...(csvRecords.length > 0 ? { csvRecords } : {}),
  };
}
