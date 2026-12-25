import { isPolishFirstName } from "./data/polish-first-names";

export type Confidence = "sure" | "guess";
export type NameOrder = "auto" | "first-last" | "last-first";
export type RosterDelimiter = "\t" | ";" | "," | null;

export type RosterColumnKey =
  | "firstName"
  | "lastName"
  | "fullName"
  | "birthYear"
  | "jerseyNumber"
  | "phone"
  | "email"
  | "parentName"
  | "parentPhone"
  | "parentEmail"
  | "ignore";

export interface DraftField<T> {
  value: T;
  confidence: Confidence;
}

export interface RosterDraft {
  id: string;
  firstName: DraftField<string>;
  lastName: DraftField<string>;
  birthYear: DraftField<string>;
  jerseyNumber: DraftField<string>;
  phone: DraftField<string>;
  email: DraftField<string>;
  parentName: DraftField<string>;
  parentPhone: DraftField<string>;
  parentEmail: DraftField<string>;
  rawLine: string;
  rawCells?: string[];
}

export interface ParseRosterOptions {
  currentYear: number;
  nameOrder: NameOrder;
}

export interface ParseRosterResult {
  rows: RosterDraft[];
  columnsDetected: RosterColumnKey[];
  delimiter: RosterDelimiter;
  hasHeader: boolean;
}

function field(value: string, confidence: Confidence = "sure"): DraftField<string> {
  return { value, confidence };
}

function emptyDraft(id: string, rawLine: string, rawCells?: string[]): RosterDraft {
  return {
    id,
    firstName: field("", "sure"),
    lastName: field("", "sure"),
    birthYear: field("", "sure"),
    jerseyNumber: field("", "sure"),
    phone: field("", "sure"),
    email: field("", "sure"),
    parentName: field("", "sure"),
    parentPhone: field("", "sure"),
    parentEmail: field("", "sure"),
    rawLine,
    ...(rawCells ? { rawCells } : {}),
  };
}

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function isNameWord(value: string): boolean {
  return /^[\p{L}][\p{L}'’-]*(?:-[\p{L}][\p{L}'’-]*)*$/u.test(value.trim());
}

const PARENT_KEYWORDS = new Set([
  "rodzic", "rodzica", "rodzice",
  "opiekun", "opiekuna",
  "mama", "mamy",
  "tata", "taty",
  "ojciec", "ojca",
  "matka", "matki",
]);

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE_PATTERN = /(?:(?:\+?48|0048)[\s-]*)?(?<!\d)\d(?:[\s-]*\d){8}(?!\d)/;
const YEAR_PATTERN = /\b(19\d{2}|20\d{2})\b/;
const AGE_PATTERN = /\b(\d{1,2})\s*(?:lat|lata|l\.|rok)\b/i;
const PREFIXED_JERSEY_PATTERN = /(?:#\s*(\d{1,3})|\bnr\.?\s*(\d{1,3})\b)/i;

function normalizePolishPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("48")) {
    return digits.slice(2);
  }
  if (digits.length === 13 && digits.startsWith("0048")) {
    return digits.slice(4);
  }
  if (digits.length === 9) {
    return digits;
  }
  return null;
}

function splitNamePair(
  firstWord: string,
  secondWord: string,
  nameOrder: NameOrder
): { firstName: DraftField<string>; lastName: DraftField<string> } {
  const w1 = firstWord.trim();
  const w2 = secondWord.trim();

  if (nameOrder === "first-last") {
    return { firstName: field(w1, "sure"), lastName: field(w2, "sure") };
  }
  if (nameOrder === "last-first") {
    return { firstName: field(w2, "sure"), lastName: field(w1, "sure") };
  }

  const w1IsFirst = isPolishFirstName(w1);
  const w2IsFirst = isPolishFirstName(w2);

  if (w1IsFirst && !w2IsFirst) {
    return { firstName: field(w1, "sure"), lastName: field(w2, "sure") };
  }
  if (!w1IsFirst && w2IsFirst) {
    return { firstName: field(w2, "sure"), lastName: field(w1, "sure") };
  }
  // Dwuznaczne (oba albo żadne na liście imion) → domyślnie Imię Nazwisko z guess.
  return { firstName: field(w1, "guess"), lastName: field(w2, "guess") };
}

function detectDelimiter(lines: string[]): RosterDelimiter {
  const sample = lines.slice(0, 10);
  const candidates: Array<"\t" | ";" | ","> = ["\t", ";", ","];

  for (const delim of candidates) {
    const counts = sample.map((line) => line.split(delim).length - 1);
    const linesWithDelim = counts.filter((count) => count >= 1).length;
    if (linesWithDelim >= 2 || (lines.length === 1 && counts[0] >= 2)) {
      // Unikamy traktowania luźnych linii z jednym przecinkiem po dacie jako CSV.
      if (delim === "," && sample.every((line) => line.split(",").length === 2)) {
        continue;
      }
      return delim;
    }
  }
  return null;
}

function mapHeaderToColumn(rawHeader: string): RosterColumnKey {
  const h = normalizeToken(rawHeader).replace(/[^a-z0-9_ ]+/g, " ").trim();
  if (!h) return "ignore";

  if ((h.includes("tel") || h.includes("phone") || h.includes("kom")) && (h.includes("rodzic") || h.includes("opiekun") || h.includes("mama") || h.includes("tata") || h.includes("parent"))) {
    return "parentPhone";
  }
  if ((h.includes("mail") || h.includes("email")) && (h.includes("rodzic") || h.includes("opiekun") || h.includes("mama") || h.includes("tata") || h.includes("parent"))) {
    return "parentEmail";
  }
  if (h.includes("rodzic") || h.includes("opiekun") || h.includes("parent")) {
    return "parentName";
  }
  if ((h.includes("imie") && h.includes("nazw")) || h === "zawodnik" || h === "gracz" || h === "name" || h === "full name") {
    return "fullName";
  }
  if (h.includes("imie") || h.includes("first")) return "firstName";
  if (h.includes("nazwisk") || h.includes("last") || h.includes("surname")) return "lastName";
  if (h.includes("rocznik") || h.includes("rok") || h.includes("birth") || h.includes("ur")) return "birthYear";
  if (h.includes("numer") || h.includes("jersey") || h === "nr" || h.startsWith("nr ")) return "jerseyNumber";
  if (h.includes("tel") || h.includes("phone") || h.includes("kom")) return "phone";
  if (h.includes("mail") || h.includes("email")) return "email";
  return "ignore";
}

function looksLikeHeaderRow(cells: string[]): boolean {
  const mapped = cells.map(mapHeaderToColumn);
  const recognized = mapped.filter((col) => col !== "ignore").length;
  const hasAnyDigit = cells.some((cell) => /\b(19|20)\d{2}\b/.test(cell) || normalizePolishPhone(cell) !== null);
  return recognized >= 2 && !hasAnyDigit;
}

function detectColumnsFromData(rows: string[][], nameOrder: NameOrder): RosterColumnKey[] {
  const colCount = Math.max(...rows.map((r) => r.length));
  const result: RosterColumnKey[] = Array.from({ length: colCount }, () => "ignore");

  let emailCount = 0;
  let phoneCount = 0;
  let nameColIndices: number[] = [];

  for (let col = 0; col < colCount; col++) {
    const values = rows.map((r) => (r[col] ?? "").trim()).filter(Boolean);
    if (values.length === 0) continue;

    if (values.every((v) => EMAIL_PATTERN.test(v))) {
      result[col] = emailCount === 0 ? "email" : "parentEmail";
      emailCount++;
      continue;
    }
    if (values.every((v) => normalizePolishPhone(v) !== null)) {
      result[col] = phoneCount === 0 ? "phone" : "parentPhone";
      phoneCount++;
      continue;
    }
    if (values.every((v) => /^(19|20)\d{2}$/.test(v))) {
      result[col] = "birthYear";
      continue;
    }
    if (values.every((v) => /^#?\d{1,2}$/.test(v) && Number(v.replace("#", "")) >= 1 && Number(v.replace("#", "")) <= 99)) {
      result[col] = "jerseyNumber";
      continue;
    }
    if (values.every((v) => v.split(/\s+/).length >= 2 && v.split(/\s+/).every(isNameWord))) {
      result[col] = nameColIndices.length === 0 ? "fullName" : "parentName";
      nameColIndices = [...nameColIndices, col];
      continue;
    }
    if (values.every((v) => isNameWord(v))) {
      nameColIndices = [...nameColIndices, col];
    }
  }

  const singleWordNameCols = nameColIndices.filter((idx) => result[idx] === "ignore");
  if (singleWordNameCols.length >= 2) {
    const [colA, colB] = singleWordNameCols;
    if (nameOrder === "first-last") {
      result[colA] = "firstName";
      result[colB] = "lastName";
    } else if (nameOrder === "last-first") {
      result[colA] = "lastName";
      result[colB] = "firstName";
    } else {
      const aFirstScore = rows.filter((r) => isPolishFirstName(r[colA] ?? "")).length;
      const bFirstScore = rows.filter((r) => isPolishFirstName(r[colB] ?? "")).length;
      if (bFirstScore > aFirstScore) {
        result[colA] = "lastName";
        result[colB] = "firstName";
      } else {
        result[colA] = "firstName";
        result[colB] = "lastName";
      }
    }
  } else if (singleWordNameCols.length === 1) {
    result[singleWordNameCols[0]] = "lastName";
  }

  return result;
}

export function applyColumnMappingToCells(
  id: string,
  cells: string[],
  rawLine: string,
  columns: RosterColumnKey[],
  options: { hasHeader: boolean; nameOrder: NameOrder }
): RosterDraft {
  const draft = emptyDraft(id, rawLine, cells);
  const confidence: Confidence = options.hasHeader ? "sure" : "guess";

  for (let col = 0; col < columns.length; col++) {
    const key = columns[col];
    const rawVal = (cells[col] ?? "").trim();
    if (!rawVal || key === "ignore") continue;

    switch (key) {
      case "firstName":
        draft.firstName = field(rawVal, confidence);
        break;
      case "lastName":
        draft.lastName = field(rawVal, confidence);
        break;
      case "fullName": {
        const words = rawVal.split(/\s+/).filter(Boolean);
        if (words.length >= 2) {
          const split = splitNamePair(words[0], words.slice(1).join(" "), options.nameOrder);
          draft.firstName = split.firstName;
          draft.lastName = split.lastName;
        } else {
          draft.lastName = field(rawVal, "guess");
        }
        break;
      }
      case "birthYear": {
        const ageMatch = rawVal.match(AGE_PATTERN);
        if (YEAR_PATTERN.test(rawVal)) {
          draft.birthYear = field(rawVal.match(YEAR_PATTERN)?.[1] ?? rawVal, confidence);
        } else if (ageMatch) {
          const age = Number(ageMatch[1]);
          draft.birthYear = field(String(new Date().getFullYear() - age), "guess");
        } else {
          draft.birthYear = field(rawVal, "guess");
        }
        break;
      }
      case "jerseyNumber": {
        const stripped = rawVal.replace(/^(?:#|nr\.?)\s*/i, "").trim();
        draft.jerseyNumber = field(stripped, confidence);
        break;
      }
      case "phone": {
        const normalized = normalizePolishPhone(rawVal);
        draft.phone = field(normalized ?? rawVal, normalized ? confidence : "guess");
        break;
      }
      case "email":
        draft.email = field(rawVal.toLowerCase(), EMAIL_PATTERN.test(rawVal) ? confidence : "guess");
        break;
      case "parentName":
        draft.parentName = field(rawVal, confidence);
        break;
      case "parentPhone": {
        const normalized = normalizePolishPhone(rawVal);
        draft.parentPhone = field(normalized ?? rawVal, normalized ? confidence : "guess");
        break;
      }
      case "parentEmail":
        draft.parentEmail = field(rawVal.toLowerCase(), EMAIL_PATTERN.test(rawVal) ? confidence : "guess");
        break;
    }
  }

  return draft;
}

function parseFreeformLine(
  id: string,
  line: string,
  options: ParseRosterOptions
): RosterDraft {
  const draft = emptyDraft(id, line);
  // Usuń ewentualne numerowanie listy na początku np. "1. ", "2) "
  let remaining = line.trim().replace(/^\d+\s*[.)]\s+/, "");

  // Oddziel część opiekuna po słowach kluczowych: rodzic / opiekun / mama / tata
  let playerPart = remaining;
  let parentPart = "";
  const parentSplitMatch = remaining.match(
    /(?:^|[\s,;(/:-])(rodzica?|opiekuna?|mam[ay]|tat[ay]|ojc(?:iec|a)|matk[ai])\s*[:=-]?\s*(.+)$/i
  );
  if (parentSplitMatch && parentSplitMatch.index !== undefined) {
    playerPart = remaining.slice(0, parentSplitMatch.index).trim();
    parentPart = parentSplitMatch[2].trim();
  }

  // --- Sekcja opiekuna ---
  if (parentPart) {
    const pEmail = parentPart.match(EMAIL_PATTERN);
    if (pEmail) {
      draft.parentEmail = field(pEmail[0].toLowerCase(), "sure");
      parentPart = parentPart.replace(pEmail[0], " ");
    }

    const pPhone = parentPart.match(PHONE_PATTERN);
    if (pPhone) {
      const normalized = normalizePolishPhone(pPhone[0]);
      if (normalized) {
        draft.parentPhone = field(normalized, "sure");
        parentPart = parentPart.replace(pPhone[0], " ");
      }
    }

    const parentNameWords = parentPart
      .split(/[\s,;()]+/)
      .filter((w) => w && !PARENT_KEYWORDS.has(normalizeToken(w)) && isNameWord(w));
    if (parentNameWords.length > 0) {
      draft.parentName = field(parentNameWords.join(" "), parentNameWords.length >= 2 ? "sure" : "guess");
    }
  }

  // --- Sekcja zawodnika ---
  remaining = playerPart;

  const emailMatch = remaining.match(EMAIL_PATTERN);
  if (emailMatch) {
    draft.email = field(emailMatch[0].toLowerCase(), "sure");
    remaining = remaining.replace(emailMatch[0], " ");
  }

  const yearMatch = remaining.match(YEAR_PATTERN);
  if (yearMatch) {
    draft.birthYear = field(yearMatch[1], "sure");
    remaining = remaining.replace(yearMatch[0], " ");
  } else {
    const ageMatch = remaining.match(AGE_PATTERN);
    if (ageMatch) {
      const age = Number(ageMatch[1]);
      if (age >= 3 && age <= 90) {
        draft.birthYear = field(String(options.currentYear - age), "guess");
        remaining = remaining.replace(ageMatch[0], " ");
      }
    }
  }

  const phoneMatch = remaining.match(PHONE_PATTERN);
  if (phoneMatch) {
    const normalized = normalizePolishPhone(phoneMatch[0]);
    if (normalized) {
      draft.phone = field(normalized, "sure");
      remaining = remaining.replace(phoneMatch[0], " ");
    }
  }

  const prefixedJersey = remaining.match(PREFIXED_JERSEY_PATTERN);
  if (prefixedJersey) {
    const rawNum = prefixedJersey[1] ?? prefixedJersey[2];
    const num = Number(rawNum);
    if (num >= 1 && num <= 99) {
      draft.jerseyNumber = field(String(num), "sure");
      remaining = remaining.replace(prefixedJersey[0], " ");
    } else if (rawNum) {
      // Poza zakresem 1-99 — usuwamy prefiks, zostawiamy jako błąd do poprawy
      draft.jerseyNumber = field(rawNum, "guess");
      remaining = remaining.replace(prefixedJersey[0], " ");
    }
  }

  // Goła liczba 1–99 jako przypuszczalny numer na koszulce
  if (!draft.jerseyNumber.value) {
    const looseNum = remaining.match(/\b(\d{1,2})\b/);
    if (looseNum) {
      const num = Number(looseNum[1]);
      if (num >= 1 && num <= 99) {
        draft.jerseyNumber = field(String(num), "guess");
        remaining = remaining.replace(looseNum[0], " ");
      }
    }
  }

  // Pozostałe słowa → imię i nazwisko
  const nameWords = remaining
    .split(/[\s,;|/•]+/)
    .map((w) => w.replace(/^[:.-]+|[:.-]+$/g, ""))
    .filter((w) => w && isNameWord(w));

  if (nameWords.length >= 2) {
    const split = splitNamePair(nameWords[0], nameWords.slice(1).join(" "), options.nameOrder);
    draft.firstName = split.firstName;
    draft.lastName = split.lastName;
  } else if (nameWords.length === 1) {
    // Samotne słowo → brak imienia (wyłapie to validatePlayerRecord jako błąd).
    draft.lastName = field(nameWords[0], "guess");
  }

  return draft;
}

export function parseRosterText(
  text: string,
  options: ParseRosterOptions
): ParseRosterResult {
  const rawLines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (rawLines.length === 0) {
    return { rows: [], columnsDetected: [], delimiter: null, hasHeader: false };
  }

  const delimiter = detectDelimiter(rawLines);
  if (delimiter) {
    const matrix = rawLines.map((line) => line.split(delimiter).map((cell) => cell.trim()));
    const hasHeader = looksLikeHeaderRow(matrix[0]);
    const columnsDetected = hasHeader
      ? matrix[0].map(mapHeaderToColumn)
      : detectColumnsFromData(matrix, options.nameOrder);
    const dataRows = hasHeader ? matrix.slice(1) : matrix;
    const dataRawLines = hasHeader ? rawLines.slice(1) : rawLines;

    const rows = dataRows
      .filter((cells) => cells.some((c) => c.length > 0))
      .map((cells, index) =>
        applyColumnMappingToCells(
          `row-${index + 1}`,
          cells,
          dataRawLines[index] ?? cells.join(delimiter),
          columnsDetected,
          { hasHeader, nameOrder: options.nameOrder }
        )
      );

    return { rows, columnsDetected, delimiter, hasHeader };
  }

  const rows = rawLines.map((line, index) =>
    parseFreeformLine(`row-${index + 1}`, line, options)
  );
  return { rows, columnsDetected: [], delimiter: null, hasHeader: false };
}

export function looksLikePlayerList(text: string): boolean {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length < 2) return false;

  const linesWithYear = lines.filter((line) => YEAR_PATTERN.test(line)).length;
  if (linesWithYear >= 2) return true;

  const linesWithTabs = lines.filter((line) => line.includes("\t")).length;
  return linesWithTabs >= 2;
}
