"use client";

import {
  DRILL_ARROW_KINDS,
  DRILL_ARROW_KIND_LABELS,
  DRILL_DIAGRAM_SVG_HEIGHT,
  DRILL_DIAGRAM_SVG_WIDTH,
  type DrillPitch,
} from "@/lib/drill-diagram/types";

const W = DRILL_DIAGRAM_SVG_WIDTH;
const H = DRILL_DIAGRAM_SVG_HEIGHT;
const PITCH_BG = "#2e7d47";
const PITCH_STRIPE = "#2a7341";
const PITCH_LINE = "#f8faf8";
const INK = "#111827";

export function PitchBackgroundSvg({ pitch }: { pitch: DrillPitch }) {
  return (
    <g aria-hidden="true">
      <rect x={0} y={0} width={W} height={H} fill={PITCH_BG} />
      {Array.from({ length: 10 }, (_, idx) =>
        idx % 2 === 0 ? (
          <rect key={idx} x={idx * 100} y={0} width={100} height={H} fill={PITCH_STRIPE} />
        ) : null
      )}

      {pitch === "blank" && (
        <g>
          {Array.from({ length: 19 }, (_, idx) => {
            const x = (idx + 1) * 50;
            return (
              <line
                key={`v-${x}`}
                x1={x}
                y1={0}
                x2={x}
                y2={H}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth={1.5}
              />
            );
          })}
          {Array.from({ length: 12 }, (_, idx) => {
            const y = (idx + 1) * 50;
            return (
              <line
                key={`h-${y}`}
                x1={0}
                y1={y}
                x2={W}
                y2={y}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth={1.5}
              />
            );
          })}
          <rect
            x={24}
            y={24}
            width={W - 48}
            height={H - 48}
            fill="none"
            stroke={PITCH_LINE}
            strokeWidth={3}
          />
        </g>
      )}

      {pitch === "full" && (
        <g fill="none" stroke={PITCH_LINE} strokeWidth={3}>
          <rect x={30} y={30} width={940} height={565} />
          <line x1={500} y1={30} x2={500} y2={595} />
          <circle cx={500} cy={312.5} r={76} />
          <circle cx={500} cy={312.5} r={4} fill={PITCH_LINE} stroke="none" />
          <rect x={30} y={142} width={146} height={341} />
          <rect x={30} y={232} width={52} height={161} />
          <circle cx={132} cy={312.5} r={3.5} fill={PITCH_LINE} stroke="none" />
          <path d="M 176 244 A 76 76 0 0 1 176 381" />
          <rect x={824} y={142} width={146} height={341} />
          <rect x={918} y={232} width={52} height={161} />
          <circle cx={868} cy={312.5} r={3.5} fill={PITCH_LINE} stroke="none" />
          <path d="M 824 244 A 76 76 0 0 0 824 381" />
        </g>
      )}

      {pitch === "half" && (
        <g fill="none" stroke={PITCH_LINE} strokeWidth={3}>
          <rect x={36} y={36} width={928} height={565} />
          <rect x={236} y={36} width={528} height={220} />
          <rect x={378} y={36} width={244} height={82} />
          <circle cx={500} cy={186} r={4} fill={PITCH_LINE} stroke="none" />
          <path d="M 420 256 A 96 96 0 0 0 580 256" />
          <rect x={442} y={16} width={116} height={20} />
          <path d="M 404 601 A 96 96 0 0 1 596 601" />
        </g>
      )}

      {pitch === "penalty" && (
        <g fill="none" stroke={PITCH_LINE} strokeWidth={3}>
          <rect x={36} y={36} width={928} height={553} />
          <rect x={136} y={36} width={728} height={330} />
          <rect x={328} y={36} width={344} height={122} />
          <circle cx={500} cy={256} r={4.5} fill={PITCH_LINE} stroke="none" />
          <path d="M 380 366 A 145 145 0 0 0 620 366" />
          <rect x={416} y={14} width={168} height={22} strokeWidth={3.5} />
        </g>
      )}

      {pitch === "futsal" && (
        <g fill="none" stroke={PITCH_LINE} strokeWidth={3}>
          <rect x={40} y={40} width={920} height={545} />
          <line x1={500} y1={40} x2={500} y2={585} />
          <circle cx={500} cy={312.5} r={68} />
          <circle cx={500} cy={312.5} r={4} fill={PITCH_LINE} stroke="none" />
          <path d="M 40 162 A 150 150 0 0 1 190 312.5 A 150 150 0 0 1 40 463" />
          <path d="M 960 162 A 150 150 0 0 0 810 312.5 A 150 150 0 0 0 960 463" />
          <circle cx={176} cy={312.5} r={3.5} fill={PITCH_LINE} stroke="none" />
          <circle cx={824} cy={312.5} r={3.5} fill={PITCH_LINE} stroke="none" />
          <rect x={24} y={274} width={16} height={77} />
          <rect x={960} y={274} width={16} height={77} />
        </g>
      )}
    </g>
  );
}

export function ArrowLegendSvg() {
  return (
    <g transform={`translate(${W - 156}, ${H - 96})`} pointerEvents="none">
      <rect
        x={0}
        y={0}
        width={144}
        height={84}
        rx={6}
        fill="rgba(255,255,255,0.94)"
        stroke={INK}
        strokeWidth={2}
      />
      {DRILL_ARROW_KINDS.map((kind, idx) => {
        const y = 20 + idx * 18;
        return (
          <g key={kind}>
            {kind === "pass" && (
              <line x1={12} y1={y} x2={46} y2={y} stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
            )}
            {kind === "run" && (
              <line
                x1={12}
                y1={y}
                x2={46}
                y2={y}
                stroke={INK}
                strokeWidth={2.5}
                strokeDasharray="6 4"
              />
            )}
            {kind === "shot" && (
              <>
                <line x1={12} y1={y - 2} x2={46} y2={y - 2} stroke={INK} strokeWidth={2} />
                <line x1={12} y1={y + 2} x2={46} y2={y + 2} stroke={INK} strokeWidth={2} />
              </>
            )}
            {kind === "dribble" && (
              <path
                d={`M 12 ${y} Q 18 ${y - 4} 24 ${y} T 36 ${y} T 46 ${y}`}
                fill="none"
                stroke={INK}
                strokeWidth={2.4}
              />
            )}
            <polygon points={`48,${y} 42,${y - 3.5} 42,${y + 3.5}`} fill={INK} />
            <text
              x={54}
              y={y + 4}
              fontFamily="Arial, sans-serif"
              fontSize={11}
              fontWeight={700}
              fill={INK}
            >
              {DRILL_ARROW_KIND_LABELS[kind]}
            </text>
          </g>
        );
      })}
    </g>
  );
}
