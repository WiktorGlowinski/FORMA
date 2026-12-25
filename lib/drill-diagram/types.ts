export const DRILL_DIAGRAM_VERSION = 1 as const;
export const DRILL_DIAGRAM_MAX_ELEMENTS = 150;
export const DRILL_DIAGRAM_MAX_BYTES = 100_000;
export const DRILL_DIAGRAM_MAX_ARROW_POINTS = 20;
export const DRILL_DIAGRAM_MIN_ARROW_POINTS = 2;
export const DRILL_DIAGRAM_SVG_WIDTH = 1000;
export const DRILL_DIAGRAM_SVG_HEIGHT = 625;
export const DRILL_DIAGRAM_GRID_STEP = 25;

export const DRILL_PITCHES = [
  "full",
  "half",
  "penalty",
  "blank",
  "futsal",
] as const;
export type DrillPitch = (typeof DRILL_PITCHES)[number];

export const DRILL_PITCH_LABELS: Record<DrillPitch, string> = {
  full: "Całe boisko",
  half: "Połowa",
  penalty: "Pole karne",
  blank: "Puste z siatką",
  futsal: "Hala / futsal",
};

export const DRILL_PLAYER_TEAMS = ["a", "b", "c", "gk", "coach"] as const;
export type DrillPlayerTeam = (typeof DRILL_PLAYER_TEAMS)[number];

export const DRILL_PLAYER_TEAM_LABELS: Record<DrillPlayerTeam, string> = {
  a: "Drużyna A",
  b: "Drużyna B",
  c: "Drużyna C",
  gk: "Bramkarz",
  coach: "Trener",
};

export const DRILL_ARROW_KINDS = ["pass", "dribble", "run", "shot"] as const;
export type DrillArrowKind = (typeof DRILL_ARROW_KINDS)[number];

export const DRILL_ARROW_KIND_LABELS: Record<DrillArrowKind, string> = {
  pass: "Podanie",
  dribble: "Prowadzenie",
  run: "Bieg bez piłki",
  shot: "Strzał",
};

export const DRILL_ZONE_COLORS = ["neutral", "a", "b", "c"] as const;
export type DrillZoneColor = (typeof DRILL_ZONE_COLORS)[number];

export const DRILL_ZONE_COLOR_LABELS: Record<DrillZoneColor, string> = {
  neutral: "Neutralna",
  a: "Strefa A",
  b: "Strefa B",
  c: "Strefa C",
};

export const DRILL_SIMPLE_ELEMENT_TYPES = [
  "ball",
  "cone",
  "marker",
  "pole",
  "ladder",
  "hurdle",
  "mini_goal",
  "goal",
  "mannequin",
] as const;
export type DrillSimpleElementType = (typeof DRILL_SIMPLE_ELEMENT_TYPES)[number];

export const DRILL_ELEMENT_TYPES = [
  "player",
  ...DRILL_SIMPLE_ELEMENT_TYPES,
  "zone",
  "text",
  "arrow",
] as const;
export type DrillElementType = (typeof DRILL_ELEMENT_TYPES)[number];

export const DRILL_ELEMENT_LABELS: Record<DrillElementType, string> = {
  player: "Zawodnik",
  ball: "Piłka",
  cone: "Stożek",
  marker: "Talerzyk",
  pole: "Tyczka",
  ladder: "Drabinka",
  hurdle: "Płotek",
  mini_goal: "Mini bramka",
  goal: "Bramka",
  mannequin: "Manekin",
  zone: "Strefa",
  text: "Tekst",
  arrow: "Strzałka",
};

export interface DrillDiagramElementBase {
  id: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
}

export interface DrillPlayerElement extends DrillDiagramElementBase {
  type: "player";
  team: DrillPlayerTeam;
  label?: string;
}

export interface DrillSimpleElement extends DrillDiagramElementBase {
  type: DrillSimpleElementType;
}

export interface DrillZoneElement extends DrillDiagramElementBase {
  type: "zone";
  width: number;
  height: number;
  color?: DrillZoneColor;
}

export interface DrillTextElement extends DrillDiagramElementBase {
  type: "text";
  text: string;
}

export interface DrillArrowPoint {
  x: number;
  y: number;
}

export interface DrillArrowElement extends DrillDiagramElementBase {
  type: "arrow";
  kind: DrillArrowKind;
  points: DrillArrowPoint[];
}

export type DrillDiagramElement =
  | DrillPlayerElement
  | DrillSimpleElement
  | DrillZoneElement
  | DrillTextElement
  | DrillArrowElement;

export interface DrillDiagram {
  version: typeof DRILL_DIAGRAM_VERSION;
  pitch: DrillPitch;
  elements: DrillDiagramElement[];
}

export function createEmptyDiagram(pitch: DrillPitch = "half"): DrillDiagram {
  return {
    version: DRILL_DIAGRAM_VERSION,
    pitch,
    elements: [],
  };
}

export function toSvgY(sceneY: number): number {
  return (sceneY * DRILL_DIAGRAM_SVG_HEIGHT) / 1000;
}

export function fromSvgY(svgY: number): number {
  return (svgY * 1000) / DRILL_DIAGRAM_SVG_HEIGHT;
}
