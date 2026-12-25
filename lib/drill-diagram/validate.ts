import {
  DRILL_ARROW_KINDS,
  DRILL_DIAGRAM_MAX_ARROW_POINTS,
  DRILL_DIAGRAM_MAX_BYTES,
  DRILL_DIAGRAM_MAX_ELEMENTS,
  DRILL_DIAGRAM_MIN_ARROW_POINTS,
  DRILL_DIAGRAM_VERSION,
  DRILL_PITCHES,
  DRILL_PLAYER_TEAMS,
  DRILL_SIMPLE_ELEMENT_TYPES,
  DRILL_ZONE_COLORS,
  type DrillArrowElement,
  type DrillArrowKind,
  type DrillArrowPoint,
  type DrillDiagram,
  type DrillDiagramElement,
  type DrillPitch,
  type DrillPlayerElement,
  type DrillPlayerTeam,
  type DrillSimpleElementType,
  type DrillTextElement,
  type DrillZoneColor,
  type DrillZoneElement,
} from "@/lib/drill-diagram/types";

export type DrillDiagramValidationResult =
  | { ok: true; value: DrillDiagram }
  | { ok: false; error: string };

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const BASE_KEYS = new Set(["id", "type", "x", "y", "rotation", "scale"]);
const DIAGRAM_KEYS = new Set(["version", "pitch", "elements"]);
const PLAYER_KEYS = new Set([...BASE_KEYS, "team", "label"]);
const ZONE_KEYS = new Set([...BASE_KEYS, "width", "height", "color"]);
const TEXT_KEYS = new Set([...BASE_KEYS, "text"]);
const ARROW_KEYS = new Set([...BASE_KEYS, "kind", "points"]);
const POINT_KEYS = new Set(["x", "y"]);

const SIMPLE_TYPE_SET = new Set<string>(DRILL_SIMPLE_ELEMENT_TYPES);
const PITCH_SET = new Set<string>(DRILL_PITCHES);
const TEAM_SET = new Set<string>(DRILL_PLAYER_TEAMS);
const ARROW_KIND_SET = new Set<string>(DRILL_ARROW_KINDS);
const ZONE_COLOR_SET = new Set<string>(DRILL_ZONE_COLORS);

const textEncoder = new TextEncoder();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyAllowedKeys(obj: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(obj).every((key) => allowed.has(key));
}

function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function roundTo2(value: number): number {
  return Math.round(value * 100) / 100;
}

function isSimpleType(value: string): value is DrillSimpleElementType {
  return SIMPLE_TYPE_SET.has(value);
}

function isPitch(value: string): value is DrillPitch {
  return PITCH_SET.has(value);
}

function isPlayerTeam(value: string): value is DrillPlayerTeam {
  return TEAM_SET.has(value);
}

function isArrowKind(value: string): value is DrillArrowKind {
  return ARROW_KIND_SET.has(value);
}

function isZoneColor(value: string): value is DrillZoneColor {
  return ZONE_COLOR_SET.has(value);
}

function validateElement(
  raw: unknown,
  index: number
): { ok: true; value: DrillDiagramElement } | { ok: false; error: string } {
  const prefix = `Element nr ${index + 1}`;
  if (!isRecord(raw)) {
    return { ok: false, error: `${prefix} ma nieprawidłowy format.` };
  }

  const { id, type, x, y, rotation, scale } = raw;
  if (typeof id !== "string" || !ID_PATTERN.test(id)) {
    return { ok: false, error: `${prefix} ma nieprawidłowy identyfikator.` };
  }
  if (typeof type !== "string") {
    return { ok: false, error: `${prefix} ma nieznany typ.` };
  }
  if (!isFiniteInRange(x, 0, 1000) || !isFiniteInRange(y, 0, 1000)) {
    return { ok: false, error: `${prefix} ma współrzędne poza zakresem 0–1000.` };
  }
  if (!isFiniteInRange(rotation, -360, 360)) {
    return { ok: false, error: `${prefix} ma obrót poza zakresem.` };
  }
  if (!isFiniteInRange(scale, 0.3, 3)) {
    return { ok: false, error: `${prefix} ma skalę poza zakresem 0.3–3.` };
  }

  const base = {
    id,
    x: roundTo2(x),
    y: roundTo2(y),
    rotation: roundTo2(rotation),
    scale: roundTo2(scale),
  };

  if (type === "player") {
    if (!hasOnlyAllowedKeys(raw, PLAYER_KEYS)) {
      return { ok: false, error: `${prefix} zawiera nieznane pola.` };
    }
    if (typeof raw.team !== "string" || !isPlayerTeam(raw.team)) {
      return { ok: false, error: `${prefix} ma nieprawidłową drużynę.` };
    }
    const element: DrillPlayerElement = {
      ...base,
      type: "player",
      team: raw.team,
    };
    if (raw.label !== undefined) {
      if (typeof raw.label !== "string" || raw.label.length > 4) {
        return { ok: false, error: `${prefix} ma etykietę dłuższą niż 4 znaki.` };
      }
      const trimmed = raw.label.trim();
      if (trimmed.length > 0) {
        element.label = trimmed;
      }
    }
    return { ok: true, value: element };
  }

  if (isSimpleType(type)) {
    if (!hasOnlyAllowedKeys(raw, BASE_KEYS)) {
      return { ok: false, error: `${prefix} zawiera nieznane pola.` };
    }
    return { ok: true, value: { ...base, type } };
  }

  if (type === "zone") {
    if (!hasOnlyAllowedKeys(raw, ZONE_KEYS)) {
      return { ok: false, error: `${prefix} zawiera nieznane pola.` };
    }
    if (!isFiniteInRange(raw.width, 20, 1000) || !isFiniteInRange(raw.height, 20, 1000)) {
      return { ok: false, error: `${prefix} ma wymiary strefy poza zakresem.` };
    }
    const element: DrillZoneElement = {
      ...base,
      type: "zone",
      width: roundTo2(raw.width),
      height: roundTo2(raw.height),
    };
    if (raw.color !== undefined) {
      if (typeof raw.color !== "string" || !isZoneColor(raw.color)) {
        return { ok: false, error: `${prefix} ma nieprawidłowy kolor strefy.` };
      }
      element.color = raw.color;
    }
    return { ok: true, value: element };
  }

  if (type === "text") {
    if (!hasOnlyAllowedKeys(raw, TEXT_KEYS)) {
      return { ok: false, error: `${prefix} zawiera nieznane pola.` };
    }
    if (typeof raw.text !== "string") {
      return { ok: false, error: `${prefix} wymaga tekstu.` };
    }
    const trimmed = raw.text.trim();
    if (trimmed.length < 1 || trimmed.length > 80) {
      return { ok: false, error: `${prefix} musi mieć od 1 do 80 znaków.` };
    }
    const element: DrillTextElement = {
      ...base,
      type: "text",
      text: trimmed,
    };
    return { ok: true, value: element };
  }

  if (type === "arrow") {
    if (!hasOnlyAllowedKeys(raw, ARROW_KEYS)) {
      return { ok: false, error: `${prefix} zawiera nieznane pola.` };
    }
    if (typeof raw.kind !== "string" || !isArrowKind(raw.kind)) {
      return { ok: false, error: `${prefix} ma nieprawidłowy rodzaj strzałki.` };
    }
    if (!Array.isArray(raw.points)) {
      return { ok: false, error: `${prefix} ma nieprawidłowe punkty strzałki.` };
    }
    if (
      raw.points.length < DRILL_DIAGRAM_MIN_ARROW_POINTS ||
      raw.points.length > DRILL_DIAGRAM_MAX_ARROW_POINTS
    ) {
      return {
        ok: false,
        error: `${prefix} musi mieć od ${DRILL_DIAGRAM_MIN_ARROW_POINTS} do ${DRILL_DIAGRAM_MAX_ARROW_POINTS} punktów.`,
      };
    }

    const points: DrillArrowPoint[] = [];
    for (const point of raw.points) {
      if (!isRecord(point) || !hasOnlyAllowedKeys(point, POINT_KEYS)) {
        return { ok: false, error: `${prefix} zawiera nieprawidłowy punkt strzałki.` };
      }
      if (!isFiniteInRange(point.x, 0, 1000) || !isFiniteInRange(point.y, 0, 1000)) {
        return { ok: false, error: `${prefix} ma punkt strzałki poza zakresem 0–1000.` };
      }
      points.push({ x: roundTo2(point.x), y: roundTo2(point.y) });
    }

    const element: DrillArrowElement = {
      ...base,
      type: "arrow",
      kind: raw.kind,
      points,
    };
    return { ok: true, value: element };
  }

  return { ok: false, error: `${prefix} ma nieznany typ elementu.` };
}

export function validateDrillDiagram(raw: unknown): DrillDiagramValidationResult {
  if (!isRecord(raw)) {
    return { ok: false, error: "Schemat ćwiczenia ma nieprawidłowy format." };
  }

  if (!hasOnlyAllowedKeys(raw, DIAGRAM_KEYS)) {
    return { ok: false, error: "Schemat ćwiczenia zawiera nieznane pola." };
  }

  let encodedBytes = 0;
  try {
    encodedBytes = textEncoder.encode(JSON.stringify(raw)).byteLength;
  } catch {
    return { ok: false, error: "Schemat ćwiczenia nie może zostać zapisany." };
  }
  if (encodedBytes > DRILL_DIAGRAM_MAX_BYTES) {
    return { ok: false, error: "Schemat ćwiczenia jest zbyt duży (maks. 100 KB)." };
  }

  if (raw.version !== DRILL_DIAGRAM_VERSION) {
    return { ok: false, error: "Nieobsługiwana wersja schematu ćwiczenia." };
  }

  if (typeof raw.pitch !== "string" || !isPitch(raw.pitch)) {
    return { ok: false, error: "Nieprawidłowe tło boiska." };
  }

  if (!Array.isArray(raw.elements)) {
    return { ok: false, error: "Lista elementów schematu jest nieprawidłowa." };
  }

  if (raw.elements.length > DRILL_DIAGRAM_MAX_ELEMENTS) {
    return {
      ok: false,
      error: `Schemat może zawierać maksymalnie ${DRILL_DIAGRAM_MAX_ELEMENTS} elementów.`,
    };
  }

  const elements: DrillDiagramElement[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.elements.length; i += 1) {
    const validated = validateElement(raw.elements[i], i);
    if (!validated.ok) return validated;
    if (seenIds.has(validated.value.id)) {
      return { ok: false, error: "Schemat zawiera powtórzony identyfikator elementu." };
    }
    seenIds.add(validated.value.id);
    elements.push(validated.value);
  }

  const diagram: DrillDiagram = {
    version: DRILL_DIAGRAM_VERSION,
    pitch: raw.pitch,
    elements,
  };

  return { ok: true, value: diagram };
}

/** Bezpieczne odczytanie sceny z bazy: nieprawidłowe dane zwraca jako null. */
export function parseStoredDrillDiagram(raw: unknown): DrillDiagram | null {
  if (raw === null || raw === undefined) return null;
  const result = validateDrillDiagram(raw);
  return result.ok ? result.value : null;
}
