import {
  DRILL_ARROW_KINDS,
  DRILL_ARROW_KIND_LABELS,
  DRILL_DIAGRAM_SVG_HEIGHT,
  DRILL_DIAGRAM_SVG_WIDTH,
  toSvgY,
  type DrillArrowElement,
  type DrillArrowKind,
  type DrillArrowPoint,
  type DrillDiagram,
  type DrillDiagramElement,
  type DrillPitch,
  type DrillPlayerTeam,
  type DrillZoneColor,
} from "@/lib/drill-diagram/types";

const W = DRILL_DIAGRAM_SVG_WIDTH;
const H = DRILL_DIAGRAM_SVG_HEIGHT;

const PITCH_BG = "#2e7d47";
const PITCH_STRIPE = "#2a7341";
const PITCH_LINE = "#f8faf8";
const INK = "#111827";

export const TEAM_STYLES: Record<
  DrillPlayerTeam,
  { fill: string; stroke: string; text: string; dash?: string }
> = {
  a: { fill: "#1d4ed8", stroke: "#ffffff", text: "#ffffff" },
  b: { fill: "#dc2626", stroke: "#ffffff", text: "#ffffff" },
  c: { fill: "#eab308", stroke: "#111827", text: "#111827" },
  gk: { fill: "#111827", stroke: "#ffffff", text: "#ffffff" },
  coach: { fill: "#ffffff", stroke: "#111827", text: "#111827", dash: "4 2" },
};

export const ZONE_STYLES: Record<DrillZoneColor, { fill: string; stroke: string }> = {
  neutral: { fill: "rgba(255,255,255,0.22)", stroke: "#ffffff" },
  a: { fill: "rgba(29,78,216,0.24)", stroke: "#1d4ed8" },
  b: { fill: "rgba(220,38,38,0.24)", stroke: "#dc2626" },
  c: { fill: "rgba(234,179,8,0.28)", stroke: "#854d0e" },
};

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Buduje ścieżkę SVG dla strzałki (dla `dribble` generuje krzywą falistą). */
export function buildArrowPathD(
  points: readonly DrillArrowPoint[],
  kind: DrillArrowKind
): string {
  if (points.length < 2) return "";
  const svgPoints = points.map((p) => ({ x: p.x, y: toSvgY(p.y) }));

  if (kind !== "dribble") {
    return svgPoints
      .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
  }

  let d = `M ${svgPoints[0].x.toFixed(1)} ${svgPoints[0].y.toFixed(1)}`;
  const amplitude = 6;
  const waveLength = 16;

  for (let i = 0; i < svgPoints.length - 1; i += 1) {
    const a = svgPoints[i];
    const b = svgPoints[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;
    const steps = Math.max(2, Math.floor(dist / waveLength));
    const stepLen = dist / steps;
    for (let s = 0; s < steps; s += 1) {
      const start = s * stepLen;
      const mid = start + stepLen / 2;
      const end = start + stepLen;
      const sign = s % 2 === 0 ? 1 : -1;
      const cx = a.x + ux * mid + nx * amplitude * sign;
      const cy = a.y + uy * mid + ny * amplitude * sign;
      const ex = a.x + ux * end;
      const ey = a.y + uy * end;
      d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    }
  }
  return d;
}

/** Zwraca przesunięte równolegle punkty (używane do podwójnej linii strzału). */
export function buildParallelArrowPaths(
  points: readonly DrillArrowPoint[],
  offset = 3.2
): { left: string; right: string } {
  const svgPoints = points.map((p) => ({ x: p.x, y: toSvgY(p.y) }));
  if (svgPoints.length < 2) return { left: "", right: "" };

  const left: Array<{ x: number; y: number }> = [];
  const right: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < svgPoints.length; i += 1) {
    const prev = svgPoints[Math.max(0, i - 1)];
    const next = svgPoints[Math.min(svgPoints.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    left.push({ x: svgPoints[i].x + nx * offset, y: svgPoints[i].y + ny * offset });
    right.push({ x: svgPoints[i].x - nx * offset, y: svgPoints[i].y - ny * offset });
  }

  const toD = (arr: Array<{ x: number; y: number }>) =>
    arr.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

  return { left: toD(left), right: toD(right) };
}

export function getArrowHeadTransform(points: readonly DrillArrowPoint[]): {
  x: number;
  y: number;
  angleDeg: number;
} {
  const last = points[points.length - 1];
  const prev = points[Math.max(0, points.length - 2)];
  const x = last.x;
  const y = toSvgY(last.y);
  const dx = last.x - prev.x;
  const dy = toSvgY(last.y) - toSvgY(prev.y);
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { x, y, angleDeg };
}

function renderPitchSvgString(pitch: DrillPitch): string {
  const stripes = Array.from({ length: 10 }, (_, idx) => {
    if (idx % 2 === 1) return "";
    return `<rect x="${idx * 100}" y="0" width="100" height="${H}" fill="${PITCH_STRIPE}" />`;
  }).join("");

  const base = `<rect x="0" y="0" width="${W}" height="${H}" fill="${PITCH_BG}" />${stripes}`;

  if (pitch === "blank") {
    const vLines = Array.from({ length: 19 }, (_, idx) => {
      const x = (idx + 1) * 50;
      return `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="rgba(255,255,255,0.2)" stroke-width="1.5" />`;
    }).join("");
    const hLines = Array.from({ length: 12 }, (_, idx) => {
      const y = (idx + 1) * 50;
      return `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="rgba(255,255,255,0.2)" stroke-width="1.5" />`;
    }).join("");
    return `${base}${vLines}${hLines}<rect x="24" y="24" width="${W - 48}" height="${H - 48}" fill="none" stroke="${PITCH_LINE}" stroke-width="3" />`;
  }

  const lineAttrs = `fill="none" stroke="${PITCH_LINE}" stroke-width="3"`;

  if (pitch === "full") {
    return `${base}
      <rect x="30" y="30" width="940" height="565" ${lineAttrs} />
      <line x1="500" y1="30" x2="500" y2="595" ${lineAttrs} />
      <circle cx="500" cy="312.5" r="76" ${lineAttrs} />
      <circle cx="500" cy="312.5" r="4" fill="${PITCH_LINE}" />
      <rect x="30" y="142" width="146" height="341" ${lineAttrs} />
      <rect x="30" y="232" width="52" height="161" ${lineAttrs} />
      <circle cx="132" cy="312.5" r="3.5" fill="${PITCH_LINE}" />
      <path d="M 176 244 A 76 76 0 0 1 176 381" ${lineAttrs} />
      <rect x="824" y="142" width="146" height="341" ${lineAttrs} />
      <rect x="918" y="232" width="52" height="161" ${lineAttrs} />
      <circle cx="868" cy="312.5" r="3.5" fill="${PITCH_LINE}" />
      <path d="M 824 244 A 76 76 0 0 0 824 381" ${lineAttrs} />`;
  }

  if (pitch === "half") {
    return `${base}
      <rect x="36" y="36" width="928" height="565" ${lineAttrs} />
      <rect x="236" y="36" width="528" height="220" ${lineAttrs} />
      <rect x="378" y="36" width="244" height="82" ${lineAttrs} />
      <circle cx="500" cy="186" r="4" fill="${PITCH_LINE}" />
      <path d="M 420 256 A 96 96 0 0 0 580 256" ${lineAttrs} />
      <rect x="442" y="16" width="116" height="20" fill="none" stroke="${PITCH_LINE}" stroke-width="3" />
      <path d="M 404 601 A 96 96 0 0 1 596 601" ${lineAttrs} />`;
  }

  if (pitch === "penalty") {
    return `${base}
      <rect x="36" y="36" width="928" height="553" ${lineAttrs} />
      <rect x="136" y="36" width="728" height="330" ${lineAttrs} />
      <rect x="328" y="36" width="344" height="122" ${lineAttrs} />
      <circle cx="500" cy="256" r="4.5" fill="${PITCH_LINE}" />
      <path d="M 380 366 A 145 145 0 0 0 620 366" ${lineAttrs} />
      <rect x="416" y="14" width="168" height="22" fill="none" stroke="${PITCH_LINE}" stroke-width="3.5" />`;
  }

  // futsal
  return `${base}
    <rect x="40" y="40" width="920" height="545" ${lineAttrs} />
    <line x1="500" y1="40" x2="500" y2="585" ${lineAttrs} />
    <circle cx="500" cy="312.5" r="68" ${lineAttrs} />
    <circle cx="500" cy="312.5" r="4" fill="${PITCH_LINE}" />
    <path d="M 40 162 A 150 150 0 0 1 190 312.5 A 150 150 0 0 1 40 463" ${lineAttrs} />
    <path d="M 960 162 A 150 150 0 0 0 810 312.5 A 150 150 0 0 0 960 463" ${lineAttrs} />
    <circle cx="176" cy="312.5" r="3.5" fill="${PITCH_LINE}" />
    <circle cx="824" cy="312.5" r="3.5" fill="${PITCH_LINE}" />
    <rect x="24" y="274" width="16" height="77" fill="none" stroke="${PITCH_LINE}" stroke-width="3" />
    <rect x="960" y="274" width="16" height="77" fill="none" stroke="${PITCH_LINE}" stroke-width="3" />`;
}

function renderArrowSvgString(el: DrillArrowElement): string {
  const head = getArrowHeadTransform(el.points);
  const headMarkup = `<g transform="translate(${head.x.toFixed(1)}, ${head.y.toFixed(1)}) rotate(${head.angleDeg.toFixed(1)})"><polygon points="0,0 -15,-7.5 -15,7.5" fill="#ffffff" stroke="${INK}" stroke-width="1.4" /></g>`;

  if (el.kind === "shot") {
    const { left, right } = buildParallelArrowPaths(el.points, 3.2);
    return `<g>
      <path d="${left}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${left}" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${right}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${right}" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      ${headMarkup}
    </g>`;
  }

  const d = buildArrowPathD(el.points, el.kind);
  const dash = el.kind === "run" ? ` stroke-dasharray="10 7"` : "";
  return `<g>
    <path d="${d}" fill="none" stroke="${INK}" stroke-width="6.2" stroke-linecap="round" stroke-linejoin="round"${dash} />
    <path d="${d}" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"${dash} />
    ${headMarkup}
  </g>`;
}

function renderElementSvgString(el: DrillDiagramElement): string {
  if (el.type === "arrow") {
    return renderArrowSvgString(el);
  }

  const cx = el.x;
  const cy = toSvgY(el.y);
  const transform = `translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${el.rotation.toFixed(1)}) scale(${el.scale.toFixed(2)})`;

  switch (el.type) {
    case "zone": {
      const style = ZONE_STYLES[el.color ?? "neutral"];
      const w = el.width;
      const h = toSvgY(el.height);
      return `<g transform="${transform}">
        <rect x="${(-w / 2).toFixed(1)}" y="${(-h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${style.fill}" stroke="${style.stroke}" stroke-width="2.5" stroke-dasharray="8 5" />
      </g>`;
    }
    case "player": {
      const style = TEAM_STYLES[el.team];
      const dash = style.dash ? ` stroke-dasharray="${style.dash}"` : "";
      const label = el.label ? escapeXml(el.label) : el.team === "coach" ? "T" : el.team === "gk" ? "B" : "";
      return `<g transform="${transform}">
        <circle cx="0" cy="0" r="18" fill="${style.fill}" stroke="${style.stroke}" stroke-width="3"${dash} />
        ${label ? `<text x="0" y="5" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="${style.text}">${label}</text>` : ""}
      </g>`;
    }
    case "ball":
      return `<g transform="${transform}">
        <circle cx="0" cy="0" r="10" fill="#ffffff" stroke="${INK}" stroke-width="2.2" />
        <polygon points="0,-5 4.5,-1.5 2.8,4 -2.8,4 -4.5,-1.5" fill="${INK}" />
      </g>`;
    case "cone":
      return `<g transform="${transform}">
        <polygon points="0,-14 -12,11 12,11" fill="#f97316" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
        <line x1="-6" y1="2" x2="6" y2="2" stroke="#ffffff" stroke-width="2.5" />
      </g>`;
    case "marker":
      return `<g transform="${transform}">
        <ellipse cx="0" cy="0" rx="13" ry="7.5" fill="#facc15" stroke="${INK}" stroke-width="2.2" />
        <ellipse cx="0" cy="0" rx="4.5" ry="2.2" fill="#ffffff" stroke="${INK}" stroke-width="1" />
      </g>`;
    case "pole":
      return `<g transform="${transform}">
        <line x1="0" y1="15" x2="0" y2="-18" stroke="${INK}" stroke-width="6.5" stroke-linecap="round" />
        <line x1="0" y1="15" x2="0" y2="-18" stroke="#facc15" stroke-width="3.5" stroke-linecap="round" />
        <circle cx="0" cy="-19" r="3" fill="${INK}" />
      </g>`;
    case "ladder":
      return `<g transform="${transform}">
        <line x1="-38" y1="-10" x2="38" y2="-10" stroke="#facc15" stroke-width="3.5" />
        <line x1="-38" y1="10" x2="38" y2="10" stroke="#facc15" stroke-width="3.5" />
        <line x1="-34" y1="-10" x2="-34" y2="10" stroke="${INK}" stroke-width="2.5" />
        <line x1="-17" y1="-10" x2="-17" y2="10" stroke="${INK}" stroke-width="2.5" />
        <line x1="0" y1="-10" x2="0" y2="10" stroke="${INK}" stroke-width="2.5" />
        <line x1="17" y1="-10" x2="17" y2="10" stroke="${INK}" stroke-width="2.5" />
        <line x1="34" y1="-10" x2="34" y2="10" stroke="${INK}" stroke-width="2.5" />
      </g>`;
    case "hurdle":
      return `<g transform="${transform}">
        <line x1="-22" y1="-6" x2="22" y2="-6" stroke="#f97316" stroke-width="5" stroke-linecap="round" />
        <line x1="-18" y1="-6" x2="-18" y2="10" stroke="${INK}" stroke-width="3" />
        <line x1="18" y1="-6" x2="18" y2="10" stroke="${INK}" stroke-width="3" />
      </g>`;
    case "mini_goal":
      return `<g transform="${transform}">
        <rect x="-26" y="-12" width="52" height="20" fill="rgba(255,255,255,0.28)" stroke="${INK}" stroke-width="3" />
        <line x1="-26" y1="-2" x2="26" y2="-2" stroke="#ffffff" stroke-width="1.2" />
        <line x1="-9" y1="-12" x2="-9" y2="8" stroke="#ffffff" stroke-width="1.2" />
        <line x1="9" y1="-12" x2="9" y2="8" stroke="#ffffff" stroke-width="1.2" />
      </g>`;
    case "goal":
      return `<g transform="${transform}">
        <rect x="-48" y="-16" width="96" height="28" fill="rgba(255,255,255,0.3)" stroke="${INK}" stroke-width="3.5" />
        <line x1="-48" y1="-2" x2="48" y2="-2" stroke="#ffffff" stroke-width="1.2" />
        <line x1="-24" y1="-16" x2="-24" y2="12" stroke="#ffffff" stroke-width="1.2" />
        <line x1="0" y1="-16" x2="0" y2="12" stroke="#ffffff" stroke-width="1.2" />
        <line x1="24" y1="-16" x2="24" y2="12" stroke="#ffffff" stroke-width="1.2" />
      </g>`;
    case "mannequin":
      return `<g transform="${transform}">
        <circle cx="0" cy="-16" r="6" fill="#e5e7eb" stroke="${INK}" stroke-width="2" />
        <rect x="-9" y="-9" width="18" height="22" rx="4" fill="#e5e7eb" stroke="${INK}" stroke-width="2" />
        <line x1="-10" y1="15" x2="10" y2="15" stroke="${INK}" stroke-width="3" stroke-linecap="round" />
      </g>`;
    case "text":
      return `<g transform="${transform}">
        <rect x="${Math.max(-220, -el.text.length * 4.7 - 8).toFixed(1)}" y="-14" width="${Math.min(440, el.text.length * 9.4 + 16).toFixed(1)}" height="28" rx="5" fill="rgba(255,255,255,0.92)" stroke="${INK}" stroke-width="2" />
        <text x="0" y="5" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="${INK}">${escapeXml(el.text)}</text>
      </g>`;
  }
}

function renderLegendSvgString(): string {
  const rows = DRILL_ARROW_KINDS.map((kind, idx) => {
    const y = 20 + idx * 18;
    let line = `<line x1="12" y1="${y}" x2="46" y2="${y}" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" />`;
    if (kind === "run") {
      line = `<line x1="12" y1="${y}" x2="46" y2="${y}" stroke="${INK}" stroke-width="2.5" stroke-dasharray="6 4" />`;
    } else if (kind === "shot") {
      line = `<line x1="12" y1="${y - 2}" x2="46" y2="${y - 2}" stroke="${INK}" stroke-width="2" /><line x1="12" y1="${y + 2}" x2="46" y2="${y + 2}" stroke="${INK}" stroke-width="2" />`;
    } else if (kind === "dribble") {
      line = `<path d="M 12 ${y} Q 18 ${y - 4} 24 ${y} T 36 ${y} T 46 ${y}" fill="none" stroke="${INK}" stroke-width="2.4" />`;
    }
    return `${line}<polygon points="48,${y} 42,${y - 3.5} 42,${y + 3.5}" fill="${INK}" /><text x="54" y="${y + 4}" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="${INK}">${escapeXml(DRILL_ARROW_KIND_LABELS[kind])}</text>`;
  }).join("");

  return `<g transform="translate(${W - 156}, ${H - 96})">
    <rect x="0" y="0" width="144" height="84" rx="6" fill="rgba(255,255,255,0.94)" stroke="${INK}" stroke-width="2" />
    ${rows}
  </g>`;
}

/** Zwraca kompletny dokument SVG gotowy do rasteryzacji na canvas -> WebP. */
export function renderDrillDiagramToSvg(diagram: DrillDiagram): string {
  const zones = diagram.elements.filter((e) => e.type === "zone");
  const arrows = diagram.elements.filter((e) => e.type === "arrow");
  const rest = diagram.elements.filter((e) => e.type !== "zone" && e.type !== "arrow");
  const ordered = [...zones, ...arrows, ...rest];

  const hasArrows = arrows.length > 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="1600" height="1000">
    ${renderPitchSvgString(diagram.pitch)}
    ${ordered.map(renderElementSvgString).join("")}
    ${hasArrows ? renderLegendSvgString() : ""}
  </svg>`;
}
