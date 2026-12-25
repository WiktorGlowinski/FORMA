import { DEFAULT_EQUIPMENT_ITEMS } from "@/lib/session-plan-equipment";
import type { EquipmentItem, SessionPlanPart } from "@/lib/session-plan-types";
import {
  IMPORT_LIMITS,
  type ImportConfidence,
  type ImportedBlock,
  type ImportedSessionPlan,
} from "./types";

function stripDiacritics(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L");
}

function normalizeKey(value: string): string {
  return stripDiacritics(value).toLowerCase().trim().replace(/\s+/g, " ");
}

function truncateWithWarning(
  value: string,
  maxLength: number,
  label: string,
  warnings: string[]
): string {
  if (value.length <= maxLength) return value;
  warnings.push(`Pole „${label}” zostało skrócone do ${maxLength} znaków.`);
  return value.slice(0, maxLength);
}

function appendText(existing: string | null, next: string): string {
  const trimmed = next.trim();
  if (!trimmed) return existing ?? "";
  return existing ? `${existing}\n${trimmed}` : trimmed;
}

function parsePositiveInt(
  raw: string,
  min: number,
  max: number,
  label: string,
  warnings: string[]
): number | null {
  const match = raw.match(/\d+/);
  if (!match) return null;
  const parsed = Number.parseInt(match[0], 10);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    warnings.push(`Wartość „${raw.trim()}” w polu „${label}” jest poza zakresem ${min}–${max}.`);
    return null;
  }
  return parsed;
}

function extractDurationFromLine(
  line: string,
  warnings: string[]
): { durationMin: number | null; rest: string; confidence: ImportConfidence | null } {
  const patterns: RegExp[] = [
    /\bczas\s*[:\-–]?\s*(\d+)\s*(?:min(?:ut)?\.?|['’])?\b/i,
    /\((\d+)\s*(?:min(?:ut)?\.?|['’])\)/i,
    /\b(\d+)\s*(?:min(?:ut)?\.?)(?=\s|$|[,.;)\-–])/i,
    /(\d+)\s*['’](?=\s|$|[,.;)\-–])/,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(line);
    if (!match) continue;
    const rawNum = Number.parseInt(match[1], 10);
    const rest = line
      .replace(match[0], "")
      .replace(/^[\s\-–:|,;]+|[\s\-–:|,;]+$/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (
      !Number.isInteger(rawNum) ||
      rawNum < IMPORT_LIMITS.minDurationMin ||
      rawNum > IMPORT_LIMITS.maxDurationMin
    ) {
      warnings.push(
        `Czas „${match[0].trim()}” jest poza zakresem ${IMPORT_LIMITS.minDurationMin}–${IMPORT_LIMITS.maxDurationMin} min.`
      );
      return { durationMin: null, rest, confidence: null };
    }
    return {
      durationMin: rawNum,
      rest,
      confidence: pattern === patterns[0] || pattern === patterns[2] ? "sure" : "guess",
    };
  }

  return { durationMin: null, rest: line, confidence: null };
}

function detectPartHeading(line: string): { part: SessionPlanPart; rest: string } | null {
  const cleaned = line
    .replace(/^[\s#*\-=•·]+/, "")
    .replace(/[:\-–\s]+$/, "")
    .trim();
  if (!cleaned) return null;

  const norm = normalizeKey(cleaned);
  const exactMappings: Array<{ part: SessionPlanPart; pattern: RegExp }> = [
    {
      part: "wstepna",
      pattern: /^(?:czesc\s+)?(?:wstepna|rozgrzewka|wprowadzenie)(?:\s+(?:i|ii|1|2))?(?:\s*[:\-–]\s*(.*))?$/i,
    },
    {
      part: "glowna",
      pattern: /^(?:czesc\s+)?(?:glowna|zasadnicza)(?:\s+(?:i|ii|iii|1|2|3))?(?:\s*[:\-–]\s*(.*))?$/i,
    },
    {
      part: "koncowa",
      pattern: /^(?:czesc\s+)?(?:koncowa|wyciszenie|schlodzenie)(?:\s+(?:i|ii|1|2))?(?:\s*[:\-–]\s*(.*))?$/i,
    },
  ];

  // Sprawdzamy po normie bez znaków diakrytycznych.
  for (const { part, pattern } of exactMappings) {
    const match = pattern.exec(norm);
    if (match) {
      return { part, rest: (match[1] ?? "").trim() };
    }
  }
  return null;
}

type HeaderKey =
  | "topic"
  | "goal"
  | "gameObjective"
  | "gamePrinciples"
  | "actions"
  | "sessionNumber"
  | "playerCount"
  | "ageGroup"
  | "equipment";

const HEADER_MATCHERS: ReadonlyArray<{ key: HeaderKey; pattern: RegExp }> = [
  { key: "topic", pattern: /^temat(?:\s+zajec)?\s*[:\-–]\s*(.+)$/i },
  { key: "gameObjective", pattern: /^cel\s+gry\s*[:\-–]\s*(.+)$/i },
  { key: "gamePrinciples", pattern: /^zasady\s+gry\s*[:\-–]\s*(.+)$/i },
  { key: "goal", pattern: /^cel(?:\s+glowny|\s+treningu)?\s*[:\-–]\s*(.+)$/i },
  { key: "actions", pattern: /^dzialania\s*[:\-–]\s*(.+)$/i },
  { key: "sessionNumber", pattern: /^nr\s+zajec\s*[:\-–]\s*(.+)$/i },
  { key: "playerCount", pattern: /^liczba\s+zawodnikow\s*[:\-–]\s*(.+)$/i },
  { key: "ageGroup", pattern: /^kategoria(?:\s+wiekowa)?\s*[:\-–]\s*(.+)$/i },
  { key: "equipment", pattern: /^(?:przybory|sprzet)\s*[:\-–]\s*(.+)$/i },
];

function matchHeaderLine(line: string): { key: HeaderKey; value: string } | null {
  const colonIdx = line.search(/[:]/);
  const norm = stripDiacritics(line).trim();
  for (const matcher of HEADER_MATCHERS) {
    const match = matcher.pattern.exec(norm);
    if (!match) continue;
    // Odtwórz oryginalną wartość (z polskimi znakami), wycinając dopasowany prefiks.
    const rawValue =
      colonIdx >= 0 && line.indexOf(":") < line.length - 1
        ? line.slice(colonIdx + 1).trim()
        : match[1].trim();
    return { key: matcher.key, value: rawValue };
  }
  return null;
}

type BlockFieldKey = "description" | "coachingPoints" | "organization" | "duration";

function matchBlockFieldLine(line: string): { key: BlockFieldKey; value: string } | null {
  const cleaned = line.replace(/^[\s\-–•*·]+/, "");
  const norm = stripDiacritics(cleaned);
  const colonIdx = cleaned.indexOf(":");
  if (colonIdx === -1) return null;
  const rawLabel = normalizeKey(norm.slice(0, colonIdx));
  const rawValue = cleaned.slice(colonIdx + 1).trim();

  if (
    rawLabel === "przebieg" ||
    rawLabel === "ograniczenia" ||
    rawLabel === "przebieg, ograniczenia" ||
    rawLabel === "opis" ||
    rawLabel === "opis / ograniczenia"
  ) {
    return { key: "description", value: rawValue };
  }
  if (
    rawLabel === "wskazowki" ||
    rawLabel === "wskazowki i korekta" ||
    rawLabel === "wskazowki trenerskie" ||
    rawLabel === "korekta" ||
    rawLabel === "uwagi"
  ) {
    return { key: "coachingPoints", value: rawValue };
  }
  if (
    rawLabel === "pole gry" ||
    rawLabel === "organizacja" ||
    rawLabel === "ustawienie"
  ) {
    return { key: "organization", value: rawValue };
  }
  if (rawLabel === "czas" || rawLabel === "czas trwania") {
    return { key: "duration", value: rawValue };
  }
  return null;
}

function parseEquipmentText(
  raw: string,
  warnings: string[]
): { items: EquipmentItem[]; other: string | null } {
  const parts = raw
    .split(/[,;|]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  const items: EquipmentItem[] = [];
  const otherParts: string[] = [];

  // Sortuj od najdłuższej nazwy, żeby „małe bramki” dopasowały się przed „bramki”.
  const knownSorted = [...DEFAULT_EQUIPMENT_ITEMS].sort((a, b) => b.length - a.length);

  for (const part of parts) {
    const partNorm = normalizeKey(part);
    const matchedName = knownSorted.find((known) => {
      const knownNorm = normalizeKey(known);
      return (
        partNorm === knownNorm ||
        partNorm.startsWith(`${knownNorm} `) ||
        partNorm.startsWith(`${knownNorm}:`) ||
        partNorm.startsWith(`${knownNorm}-`) ||
        partNorm.startsWith(`${knownNorm}–`)
      );
    });

    if (!matchedName) {
      otherParts.push(part);
      continue;
    }

    if (items.some((item) => item.name === matchedName)) {
      continue;
    }

    const tail = part.slice(matchedName.length).trim();
    const hasCheckmark = /[✓✔]/.test(tail);
    const qtyMatch = tail.match(/\d+/);
    let qty: number | null = null;
    if (qtyMatch && !hasCheckmark) {
      qty = parsePositiveInt(
        qtyMatch[0],
        1,
        IMPORT_LIMITS.maxEquipmentQty,
        matchedName,
        warnings
      );
    } else if (qtyMatch) {
      qty = parsePositiveInt(
        qtyMatch[0],
        1,
        IMPORT_LIMITS.maxEquipmentQty,
        matchedName,
        warnings
      );
    }

    if (items.length >= IMPORT_LIMITS.maxEquipmentItems) {
      warnings.push(
        `Lista przyborów przekracza limit ${IMPORT_LIMITS.maxEquipmentItems} pozycji — nadmiar został pominięty.`
      );
      otherParts.push(part);
      continue;
    }
    items.push({ name: matchedName, qty });
  }

  return {
    items,
    other: otherParts.length > 0 ? otherParts.join(", ") : null,
  };
}

function isBulletOrNumberedLine(line: string): boolean {
  return /^(?:[-–•*·]\s+|\d+[.)]\s+)/.test(line);
}

function stripBulletPrefix(line: string): string {
  return line.replace(/^(?:[-–•*·]\s+|\d+[.)]\s+)/, "").trim();
}

export function parseSessionPlanText(input: string): ImportedSessionPlan {
  const warnings: string[] = [];
  const unassignedLines: string[] = [];
  const blocks: ImportedBlock[] = [];

  const result: ImportedSessionPlan = {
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
    blocks,
    unassignedText: "",
    warnings,
  };

  if (typeof input !== "string" || !input.trim()) {
    warnings.push("Wklejony tekst jest pusty.");
    return result;
  }

  const lines = input
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\t+/g, " ").trim());

  let currentPart: SessionPlanPart | null = null;
  let sawAnyPartHeading = false;
  let currentBlock: ImportedBlock | null = null;
  let activeField: Exclude<BlockFieldKey, "duration"> | null = null;
  const getCurrentBlock = (): ImportedBlock | null => currentBlock;

  const commitBlock = () => {
    if (!currentBlock) return;
    const title = truncateWithWarning(
      currentBlock.title.trim() || "Ćwiczenie",
      IMPORT_LIMITS.maxTitleLength,
      "Tytuł ćwiczenia",
      warnings
    );
    const description = currentBlock.description
      ? truncateWithWarning(
          currentBlock.description,
          IMPORT_LIMITS.maxDescriptionLength,
          "Opis",
          warnings
        )
      : null;
    const organization = currentBlock.organization
      ? truncateWithWarning(
          currentBlock.organization,
          IMPORT_LIMITS.maxOrganizationLength,
          "Organizacja",
          warnings
        )
      : null;
    const coachingPoints = currentBlock.coachingPoints
      ? truncateWithWarning(
          currentBlock.coachingPoints,
          IMPORT_LIMITS.maxCoachingPointsLength,
          "Wskazówki",
          warnings
        )
      : null;

    if (blocks.length >= IMPORT_LIMITS.maxBlocks) {
      warnings.push(
        `Konspekt zawiera ponad ${IMPORT_LIMITS.maxBlocks} bloków — nadmiar został ucięty.`
      );
      currentBlock = null;
      activeField = null;
      return;
    }

    blocks.push({
      ...currentBlock,
      title,
      description,
      organization,
      coachingPoints,
    });
    currentBlock = null;
    activeField = null;
  };

  const startBlock = (rawLine: string, fallbackPart: SessionPlanPart, partGuessed: boolean) => {
    commitBlock();
    const withoutBullet = stripBulletPrefix(rawLine);
    const { durationMin, rest, confidence } = extractDurationFromLine(withoutBullet, warnings);
    const title = rest || withoutBullet || "Ćwiczenie";
    const blockConfidence: Partial<Record<keyof ImportedBlock, ImportConfidence>> = {};
    if (partGuessed) blockConfidence.part = "guess";
    if (confidence) blockConfidence.durationMin = confidence;
    if (!rest) blockConfidence.title = "guess";

    currentBlock = {
      part: fallbackPart,
      title,
      durationMin,
      description: null,
      organization: null,
      coachingPoints: null,
      image: null,
      confidence: blockConfidence,
    };
    activeField = null;
  };

  for (const line of lines) {
    if (!line) {
      activeField = null;
      continue;
    }

    const partHeading = detectPartHeading(line);
    if (partHeading) {
      commitBlock();
      sawAnyPartHeading = true;
      currentPart = partHeading.part;
      if (partHeading.rest) {
        startBlock(partHeading.rest, currentPart, false);
      }
      continue;
    }

    const header = matchHeaderLine(line);
    if (header && !currentBlock) {
      switch (header.key) {
        case "topic":
          result.topic = truncateWithWarning(header.value, IMPORT_LIMITS.maxGoalLength, "Temat", warnings);
          break;
        case "goal":
          result.goal = truncateWithWarning(header.value, IMPORT_LIMITS.maxGoalLength, "Cel", warnings);
          break;
        case "gameObjective":
          result.gameObjective = truncateWithWarning(
            header.value,
            IMPORT_LIMITS.maxGoalLength,
            "Cel gry",
            warnings
          );
          break;
        case "gamePrinciples":
          result.gamePrinciples = truncateWithWarning(
            header.value,
            IMPORT_LIMITS.maxGoalLength,
            "Zasady gry",
            warnings
          );
          break;
        case "actions":
          result.actions = truncateWithWarning(
            header.value,
            IMPORT_LIMITS.maxGoalLength,
            "Działania",
            warnings
          );
          break;
        case "sessionNumber":
          result.sessionNumber = parsePositiveInt(
            header.value,
            IMPORT_LIMITS.minSessionNumber,
            IMPORT_LIMITS.maxSessionNumber,
            "Nr zajęć",
            warnings
          );
          break;
        case "playerCount":
          result.playerCount = parsePositiveInt(
            header.value,
            IMPORT_LIMITS.minPlayerCount,
            IMPORT_LIMITS.maxPlayerCount,
            "Liczba zawodników",
            warnings
          );
          break;
        case "ageGroup":
          result.ageGroup = header.value.slice(0, 40) || null;
          break;
        case "equipment": {
          const parsedEq = parseEquipmentText(header.value, warnings);
          result.equipmentItems = parsedEq.items;
          result.equipmentOther = parsedEq.other
            ? truncateWithWarning(
                parsedEq.other,
                IMPORT_LIMITS.maxEquipmentOtherLength,
                "Sprzęt (Inne)",
                warnings
              )
            : null;
          break;
        }
      }
      continue;
    }

    const blockField = matchBlockFieldLine(line);
    if (blockField) {
      if (!getCurrentBlock()) {
        if (currentPart) {
          startBlock("Ćwiczenie", currentPart, false);
        } else {
          unassignedLines.push(line);
          continue;
        }
      }
      const target = getCurrentBlock();
      if (!target) continue;
      if (blockField.key === "duration") {
        const parsed = extractDurationFromLine(`Czas: ${blockField.value}`, warnings);
        if (parsed.durationMin !== null) {
          target.durationMin = parsed.durationMin;
          target.confidence.durationMin = "sure";
        }
        activeField = null;
      } else {
        target[blockField.key] = appendText(target[blockField.key], blockField.value);
        target.confidence[blockField.key] = "sure";
        activeField = blockField.key;
      }
      continue;
    }

    if (currentPart) {
      const existing = getCurrentBlock();
      if (!existing || isBulletOrNumberedLine(line)) {
        startBlock(line, currentPart, false);
      } else if (activeField) {
        existing[activeField] = appendText(existing[activeField], line);
      } else {
        const durationOnly = extractDurationFromLine(line, warnings);
        if (durationOnly.durationMin !== null && existing.durationMin === null && !durationOnly.rest) {
          existing.durationMin = durationOnly.durationMin;
          existing.confidence.durationMin = durationOnly.confidence ?? "guess";
        } else {
          existing.description = appendText(existing.description, line);
          if (!existing.confidence.description) {
            existing.confidence.description = "guess";
          }
        }
      }
      continue;
    }

    // Brak sekcji: zbieramy tekst poza nagłówkiem.
    unassignedLines.push(line);
  }

  commitBlock();

  // Brak etykiet części — spróbujmy wrzucić nieprzypisany tekst jako blok w części głównej.
  if (!sawAnyPartHeading && blocks.length === 0 && unassignedLines.length > 0) {
    warnings.push(
      "Nie wykryto podziału na części — cały tekst trafił do części głównej."
    );
    const bulletLines = unassignedLines.filter(isBulletOrNumberedLine);
    if (bulletLines.length > 0) {
      for (const rawLine of unassignedLines) {
        const active = getCurrentBlock();
        if (isBulletOrNumberedLine(rawLine)) {
          startBlock(rawLine, "glowna", true);
        } else if (active) {
          active.description = appendText(active.description, rawLine);
          active.confidence.description = "guess";
        } else {
          startBlock(rawLine, "glowna", true);
        }
      }
      commitBlock();
    } else {
      const [first, ...rest] = unassignedLines;
      startBlock(first, "glowna", true);
      const active = getCurrentBlock();
      if (active && rest.length > 0) {
        active.description = rest.join("\n");
        active.confidence.description = "guess";
      }
      commitBlock();
    }
    unassignedLines.length = 0;
  } else if (!sawAnyPartHeading && blocks.length === 0) {
    warnings.push("Nie wykryto części treningu ani ćwiczeń.");
  }

  result.unassignedText = unassignedLines.join("\n");
  return result;
}
