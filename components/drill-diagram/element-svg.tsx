"use client";

import type { PointerEvent as ReactPointerEvent } from "react";
import {
  buildArrowPathD,
  buildParallelArrowPaths,
  getArrowHeadTransform,
  TEAM_STYLES,
  ZONE_STYLES,
} from "@/lib/drill-diagram/render";
import {
  toSvgY,
  type DrillDiagramElement,
  type DrillElementType,
} from "@/lib/drill-diagram/types";

const INK = "#111827";

export function ToolFlatIcon({ type }: { type: DrillElementType | "select" }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
      {type === "select" && (
        <path
          d="M5 3l14 9-6 1.5L10.5 20 5 3z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
      )}
      {type === "player" && (
        <>
          <circle cx={12} cy={12} r={8.5} fill="none" stroke="currentColor" strokeWidth={2.2} />
          <text x={12} y={16} textAnchor="middle" fontSize={10} fontWeight={700} fill="currentColor">
            9
          </text>
        </>
      )}
      {type === "ball" && (
        <>
          <circle cx={12} cy={12} r={8} fill="none" stroke="currentColor" strokeWidth={2} />
          <polygon points="12,7.5 16,10.5 14.4,15.5 9.6,15.5 8,10.5" fill="currentColor" />
        </>
      )}
      {type === "cone" && (
        <>
          <polygon
            points="12,4 5,19 19,19"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <line x1={8.5} y1={13} x2={15.5} y2={13} stroke="currentColor" strokeWidth={1.8} />
        </>
      )}
      {type === "marker" && (
        <>
          <ellipse cx={12} cy={13} rx={8.5} ry={4.5} fill="none" stroke="currentColor" strokeWidth={2} />
          <ellipse cx={12} cy={13} rx={2.5} ry={1.3} fill="currentColor" />
        </>
      )}
      {type === "pole" && (
        <>
          <line x1={12} y1={20} x2={12} y2={5} stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" />
          <circle cx={12} cy={4.5} r={2} fill="currentColor" />
        </>
      )}
      {type === "ladder" && (
        <>
          <line x1={3} y1={8} x2={21} y2={8} stroke="currentColor" strokeWidth={2} />
          <line x1={3} y1={16} x2={21} y2={16} stroke="currentColor" strokeWidth={2} />
          <line x1={6} y1={8} x2={6} y2={16} stroke="currentColor" strokeWidth={1.8} />
          <line x1={12} y1={8} x2={12} y2={16} stroke="currentColor" strokeWidth={1.8} />
          <line x1={18} y1={8} x2={18} y2={16} stroke="currentColor" strokeWidth={1.8} />
        </>
      )}
      {type === "hurdle" && (
        <>
          <line x1={4} y1={9} x2={20} y2={9} stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" />
          <line x1={6} y1={9} x2={6} y2={18} stroke="currentColor" strokeWidth={2} />
          <line x1={18} y1={9} x2={18} y2={18} stroke="currentColor" strokeWidth={2} />
        </>
      )}
      {type === "mini_goal" && (
        <>
          <rect x={4} y={7} width={16} height={10} fill="none" stroke="currentColor" strokeWidth={2} />
          <line x1={9.5} y1={7} x2={9.5} y2={17} stroke="currentColor" strokeWidth={1.1} />
          <line x1={14.5} y1={7} x2={14.5} y2={17} stroke="currentColor" strokeWidth={1.1} />
          <line x1={4} y1={12} x2={20} y2={12} stroke="currentColor" strokeWidth={1.1} />
        </>
      )}
      {type === "goal" && (
        <>
          <rect x={2.5} y={6} width={19} height={12} fill="none" stroke="currentColor" strokeWidth={2.2} />
          <line x1={7} y1={6} x2={7} y2={18} stroke="currentColor" strokeWidth={1.1} />
          <line x1={12} y1={6} x2={12} y2={18} stroke="currentColor" strokeWidth={1.1} />
          <line x1={17} y1={6} x2={17} y2={18} stroke="currentColor" strokeWidth={1.1} />
          <line x1={2.5} y1={12} x2={21.5} y2={12} stroke="currentColor" strokeWidth={1.1} />
        </>
      )}
      {type === "mannequin" && (
        <>
          <circle cx={12} cy={6} r={3} fill="none" stroke="currentColor" strokeWidth={2} />
          <rect x={7.5} y={9.5} width={9} height={8.5} rx={2} fill="none" stroke="currentColor" strokeWidth={2} />
          <line x1={7} y1={20} x2={17} y2={20} stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
        </>
      )}
      {type === "zone" && (
        <rect
          x={4}
          y={6}
          width={16}
          height={12}
          rx={2}
          fill="currentColor"
          fillOpacity={0.18}
          stroke="currentColor"
          strokeWidth={2}
          strokeDasharray="3 2"
        />
      )}
      {type === "text" && (
        <text x={12} y={17} textAnchor="middle" fontSize={14} fontWeight={800} fill="currentColor">
          T
        </text>
      )}
      {type === "arrow" && (
        <>
          <line x1={4} y1={17} x2={17} y2={7} stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" />
          <polygon points="20,5 12.5,6 16.5,11.5" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

interface DiagramElementSvgProps {
  element: DrillDiagramElement;
  selected: boolean;
  onPointerDown: (event: ReactPointerEvent<SVGGElement>, element: DrillDiagramElement) => void;
  onRotateStart: (event: ReactPointerEvent<SVGGElement>, element: DrillDiagramElement) => void;
}

export function DiagramElementSvg({
  element,
  selected,
  onPointerDown,
  onRotateStart,
}: DiagramElementSvgProps) {
  if (element.type === "arrow") {
    const head = getArrowHeadTransform(element.points);
    const hitD = buildArrowPathD(element.points, "pass");
    const renderD = buildArrowPathD(element.points, element.kind);
    const parallel = element.kind === "shot" ? buildParallelArrowPaths(element.points, 3.2) : null;

    return (
      <g
        data-diagram-element={element.id}
        data-diagram-type="arrow"
        onPointerDown={(event) => onPointerDown(event, element)}
        className="cursor-move"
      >
        <path d={hitD} fill="none" stroke="transparent" strokeWidth={26} />
        {selected && (
          <path
            d={hitD}
            fill="none"
            stroke="#38bdf8"
            strokeWidth={12}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.75}
          />
        )}
        {parallel ? (
          <>
            <path d={parallel.left} fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            <path d={parallel.left} fill="none" stroke="#ffffff" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
            <path d={parallel.right} fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            <path d={parallel.right} fill="none" stroke="#ffffff" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <path
              d={renderD}
              fill="none"
              stroke={INK}
              strokeWidth={6.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={element.kind === "run" ? "10 7" : undefined}
            />
            <path
              d={renderD}
              fill="none"
              stroke="#ffffff"
              strokeWidth={3.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={element.kind === "run" ? "10 7" : undefined}
            />
          </>
        )}
        <g transform={`translate(${head.x}, ${head.y}) rotate(${head.angleDeg})`}>
          <polygon points="0,0 -15,-7.5 -15,7.5" fill="#ffffff" stroke={INK} strokeWidth={1.4} />
        </g>
        {selected &&
          element.points.map((pt, idx) => (
            <circle
              key={idx}
              cx={pt.x}
              cy={toSvgY(pt.y)}
              r={6}
              fill="#38bdf8"
              stroke="#ffffff"
              strokeWidth={2}
            />
          ))}
      </g>
    );
  }

  const cx = element.x;
  const cy = toSvgY(element.y);
  const rotateOffset = element.type === "zone" ? -(toSvgY(element.height) / 2) - 26 : -40;

  return (
    <g
      data-diagram-element={element.id}
      data-diagram-type={element.type}
      transform={`translate(${cx}, ${cy}) rotate(${element.rotation}) scale(${element.scale})`}
      onPointerDown={(event) => onPointerDown(event, element)}
      className="cursor-move"
    >
      {element.type === "zone" && (() => {
        const style = ZONE_STYLES[element.color ?? "neutral"];
        const w = element.width;
        const h = toSvgY(element.height);
        return (
          <rect
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            rx={6}
            fill={style.fill}
            stroke={style.stroke}
            strokeWidth={2.5}
            strokeDasharray="8 5"
          />
        );
      })()}

      {element.type === "player" && (() => {
        const style = TEAM_STYLES[element.team];
        const label =
          element.label || (element.team === "coach" ? "T" : element.team === "gk" ? "B" : "");
        return (
          <>
            <circle
              cx={0}
              cy={0}
              r={18}
              fill={style.fill}
              stroke={style.stroke}
              strokeWidth={3}
              strokeDasharray={style.dash}
            />
            {label && (
              <text
                x={0}
                y={5}
                textAnchor="middle"
                fontFamily="Arial, sans-serif"
                fontSize={14}
                fontWeight={700}
                fill={style.text}
                pointerEvents="none"
              >
                {label}
              </text>
            )}
          </>
        );
      })()}

      {element.type === "ball" && (
        <>
          <circle cx={0} cy={0} r={10} fill="#ffffff" stroke={INK} strokeWidth={2.2} />
          <polygon points="0,-5 4.5,-1.5 2.8,4 -2.8,4 -4.5,-1.5" fill={INK} />
        </>
      )}

      {element.type === "cone" && (
        <>
          <polygon points="0,-14 -12,11 12,11" fill="#f97316" stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
          <line x1={-6} y1={2} x2={6} y2={2} stroke="#ffffff" strokeWidth={2.5} />
        </>
      )}

      {element.type === "marker" && (
        <>
          <ellipse cx={0} cy={0} rx={13} ry={7.5} fill="#facc15" stroke={INK} strokeWidth={2.2} />
          <ellipse cx={0} cy={0} rx={4.5} ry={2.2} fill="#ffffff" stroke={INK} strokeWidth={1} />
        </>
      )}

      {element.type === "pole" && (
        <>
          <line x1={0} y1={15} x2={0} y2={-18} stroke={INK} strokeWidth={6.5} strokeLinecap="round" />
          <line x1={0} y1={15} x2={0} y2={-18} stroke="#facc15" strokeWidth={3.5} strokeLinecap="round" />
          <circle cx={0} cy={-19} r={3} fill={INK} />
        </>
      )}

      {element.type === "ladder" && (
        <>
          <line x1={-38} y1={-10} x2={38} y2={-10} stroke="#facc15" strokeWidth={3.5} />
          <line x1={-38} y1={10} x2={38} y2={10} stroke="#facc15" strokeWidth={3.5} />
          {[-34, -17, 0, 17, 34].map((xPos) => (
            <line key={xPos} x1={xPos} y1={-10} x2={xPos} y2={10} stroke={INK} strokeWidth={2.5} />
          ))}
        </>
      )}

      {element.type === "hurdle" && (
        <>
          <line x1={-22} y1={-6} x2={22} y2={-6} stroke="#f97316" strokeWidth={5} strokeLinecap="round" />
          <line x1={-18} y1={-6} x2={-18} y2={10} stroke={INK} strokeWidth={3} />
          <line x1={18} y1={-6} x2={18} y2={10} stroke={INK} strokeWidth={3} />
        </>
      )}

      {element.type === "mini_goal" && (
        <>
          <rect x={-26} y={-12} width={52} height={20} fill="rgba(255,255,255,0.28)" stroke={INK} strokeWidth={3} />
          <line x1={-26} y1={-2} x2={26} y2={-2} stroke="#ffffff" strokeWidth={1.2} />
          <line x1={-9} y1={-12} x2={-9} y2={8} stroke="#ffffff" strokeWidth={1.2} />
          <line x1={9} y1={-12} x2={9} y2={8} stroke="#ffffff" strokeWidth={1.2} />
        </>
      )}

      {element.type === "goal" && (
        <>
          <rect x={-48} y={-16} width={96} height={28} fill="rgba(255,255,255,0.3)" stroke={INK} strokeWidth={3.5} />
          <line x1={-48} y1={-2} x2={48} y2={-2} stroke="#ffffff" strokeWidth={1.2} />
          {[-24, 0, 24].map((xPos) => (
            <line key={xPos} x1={xPos} y1={-16} x2={xPos} y2={12} stroke="#ffffff" strokeWidth={1.2} />
          ))}
        </>
      )}

      {element.type === "mannequin" && (
        <>
          <circle cx={0} cy={-16} r={6} fill="#e5e7eb" stroke={INK} strokeWidth={2} />
          <rect x={-9} y={-9} width={18} height={22} rx={4} fill="#e5e7eb" stroke={INK} strokeWidth={2} />
          <line x1={-10} y1={15} x2={10} y2={15} stroke={INK} strokeWidth={3} strokeLinecap="round" />
        </>
      )}

      {element.type === "text" && (
        <>
          <rect
            x={Math.max(-220, -element.text.length * 4.7 - 8)}
            y={-14}
            width={Math.min(440, element.text.length * 9.4 + 16)}
            height={28}
            rx={5}
            fill="rgba(255,255,255,0.92)"
            stroke={INK}
            strokeWidth={2}
          />
          <text
            x={0}
            y={5}
            textAnchor="middle"
            fontFamily="Arial, sans-serif"
            fontSize={14}
            fontWeight={700}
            fill={INK}
            pointerEvents="none"
          >
            {element.text}
          </text>
        </>
      )}

      {/* Dodatkowy niewidoczny obszar dotyku min. 44 px dla wygody na telefonie */}
      {element.type !== "zone" && <circle cx={0} cy={0} r={24} fill="transparent" />}

      {selected && (
        <g>
          <circle
            cx={0}
            cy={0}
            r={element.type === "zone" ? 0 : 25}
            fill="none"
            stroke="#38bdf8"
            strokeWidth={2.5}
            strokeDasharray="5 3"
            pointerEvents="none"
          />
          <line
            x1={0}
            y1={element.type === "zone" ? -toSvgY(element.height) / 2 : -25}
            x2={0}
            y2={rotateOffset}
            stroke="#38bdf8"
            strokeWidth={2}
            pointerEvents="none"
          />
          <g
            transform={`translate(0, ${rotateOffset})`}
            onPointerDown={(event) => {
              event.stopPropagation();
              onRotateStart(event, element);
            }}
            className="cursor-grab"
            role="button"
            aria-label="Obróć element"
          >
            <circle cx={0} cy={0} r={22} fill="transparent" />
            <circle cx={0} cy={0} r={8.5} fill="#38bdf8" stroke="#ffffff" strokeWidth={2.2} />
          </g>
        </g>
      )}
    </g>
  );
}
