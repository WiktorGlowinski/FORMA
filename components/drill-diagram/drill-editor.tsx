"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Check,
  Copy,
  Grid,
  Info,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Redo2,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { exportAndUploadDrillDiagram } from "@/components/drill-diagram/export-webp";
import { DiagramElementSvg, ToolFlatIcon } from "@/components/drill-diagram/element-svg";
import { ArrowLegendSvg, PitchBackgroundSvg } from "@/components/drill-diagram/pitch-svg";
import {
  buildArrowPathD,
} from "@/lib/drill-diagram/render";
import {
  createEmptyDiagram,
  DRILL_ARROW_KINDS,
  DRILL_ARROW_KIND_LABELS,
  DRILL_DIAGRAM_GRID_STEP,
  DRILL_DIAGRAM_MAX_ARROW_POINTS,
  DRILL_DIAGRAM_MAX_ELEMENTS,
  DRILL_DIAGRAM_SVG_HEIGHT,
  DRILL_DIAGRAM_SVG_WIDTH,
  DRILL_ELEMENT_LABELS,
  DRILL_PITCHES,
  DRILL_PITCH_LABELS,
  DRILL_PLAYER_TEAMS,
  DRILL_PLAYER_TEAM_LABELS,
  DRILL_ZONE_COLORS,
  DRILL_ZONE_COLOR_LABELS,
  fromSvgY,
  toSvgY,
  type DrillArrowElement,
  type DrillArrowKind,
  type DrillArrowPoint,
  type DrillDiagram,
  type DrillDiagramElement,
  type DrillElementType,
  type DrillPitch,
  type DrillPlayerTeam,
  type DrillSimpleElementType,
  type DrillZoneColor,
} from "@/lib/drill-diagram/types";
import { getErrorMessage } from "@/lib/error-message";

const MAX_HISTORY = 60;
const W = DRILL_DIAGRAM_SVG_WIDTH;
const H = DRILL_DIAGRAM_SVG_HEIGHT;

type EditorTool = "select" | DrillElementType;

const TOOL_ORDER: EditorTool[] = [
  "select",
  "player",
  "ball",
  "cone",
  "marker",
  "pole",
  "ladder",
  "hurdle",
  "mini_goal",
  "goal",
  "mannequin",
  "zone",
  "text",
  "arrow",
];

const SIMPLE_TOOLS = new Set<string>([
  "ball",
  "cone",
  "marker",
  "pole",
  "ladder",
  "hurdle",
  "mini_goal",
  "goal",
  "mannequin",
]);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().slice(0, 12);
  }
  return `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function cloneDiagram(diagram: DrillDiagram): DrillDiagram {
  return {
    version: diagram.version,
    pitch: diagram.pitch,
    elements: diagram.elements.map((el) =>
      el.type === "arrow"
        ? { ...el, points: el.points.map((pt) => ({ ...pt })) }
        : { ...el }
    ),
  };
}

export interface DrillEditorSaveResult {
  imagePath: string;
  imageUrl: string;
  diagram: DrillDiagram;
}

export interface DrillEditorProps {
  open: boolean;
  initialDiagram?: DrillDiagram | null;
  hasExistingImage?: boolean;
  onSave: (result: DrillEditorSaveResult) => void;
  onCancel: () => void;
}

type DragState =
  | {
      mode: "move";
      elementId: string;
      startX: number;
      startY: number;
      originX: number;
      originY: number;
      originPoints?: DrillArrowPoint[];
      baseDiagram: DrillDiagram;
      moved: boolean;
    }
  | {
      mode: "rotate";
      elementId: string;
      centerX: number;
      centerY: number;
      baseDiagram: DrillDiagram;
      moved: boolean;
    };

export function DrillEditor(props: DrillEditorProps) {
  if (!props.open) return null;
  return (
    <DrillEditorInner
      initialDiagram={props.initialDiagram ?? null}
      hasExistingImage={props.hasExistingImage ?? false}
      onSave={props.onSave}
      onCancel={props.onCancel}
    />
  );
}

function DrillEditorInner({
  initialDiagram = null,
  hasExistingImage = false,
  onSave,
  onCancel,
}: Omit<DrillEditorProps, "open">) {
  const [diagram, setDiagram] = useState<DrillDiagram>(() =>
    initialDiagram ? cloneDiagram(initialDiagram) : createEmptyDiagram("half")
  );
  const [past, setPast] = useState<DrillDiagram[]>([]);
  const [future, setFuture] = useState<DrillDiagram[]>([]);
  const [tool, setTool] = useState<EditorTool>("select");
  const [playerTeam, setPlayerTeam] = useState<DrillPlayerTeam>("a");
  const [arrowKind, setArrowKind] = useState<DrillArrowKind>("pass");
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftArrowPoints, setDraftArrowPoints] = useState<DrillArrowPoint[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showLegend, setShowLegend] = useState(true);
  const [propsDrawerOpen, setPropsDrawerOpen] = useState(false);
  const [toolHint, setToolHint] = useState<{ tool: EditorTool; label: string } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen] = useState(
    () =>
      typeof document !== "undefined" &&
      typeof document.documentElement.requestFullscreen === "function" &&
      document.fullscreenEnabled !== false
  );
  const [confirmReplace, setConfirmReplace] = useState(
    Boolean(hasExistingImage && !initialDiagram)
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const diagramRef = useRef<DrillDiagram>(diagram);
  const toolHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    document.documentElement.dataset.drillEditorOpen = "true";
    return () => {
      delete document.documentElement.dataset.drillEditorOpen;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toolHintTimerRef.current) {
        clearTimeout(toolHintTimerRef.current);
      }
    };
  }, []);

  function showToolHint(item: EditorTool, label: string) {
    setToolHint({ tool: item, label });
    if (toolHintTimerRef.current) {
      clearTimeout(toolHintTimerRef.current);
    }
    toolHintTimerRef.current = setTimeout(() => {
      setToolHint(null);
      toolHintTimerRef.current = null;
    }, 2200);
  }

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);

  async function toggleFullscreen() {
    const container = containerRef.current;
    if (!container || !canFullscreen) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
        try {
          const orientation = screen.orientation as ScreenOrientation & {
            lock?: (orientation: "landscape") => Promise<void>;
          };
          if (typeof orientation?.lock === "function") {
            await orientation.lock("landscape");
          }
        } catch {
          // Przeglądarka nie pozwala na blokadę orientacji — kontynuuj w pełnym ekranie.
        }
      }
    } catch {
      // Pełny ekran niedostępny lub odrzucony przez użytkownika.
    }
  }

  function handleCloseEditor() {
    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    onCancel();
  }

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);

  async function toggleFullscreen() {
    const container = containerRef.current;
    if (!container || !canFullscreen) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
        try {
          const orientation = screen.orientation as ScreenOrientation & {
            lock?: (orientation: "landscape") => Promise<void>;
          };
          if (typeof orientation?.lock === "function") {
            await orientation.lock("landscape");
          }
        } catch {
          // Przeglądarka nie pozwala na blokadę orientacji — kontynuuj w pełnym ekranie.
        }
      }
    } catch {
      // Pełny ekran niedostępny lub odrzucony przez użytkownika.
    }
  }

  function handleCloseEditor() {
    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    onCancel();
  }

  useEffect(() => {
    diagramRef.current = diagram;
  }, [diagram]);

  const commitDiagram = useCallback((next: DrillDiagram, previous?: DrillDiagram) => {
    const prev = previous ?? diagramRef.current;
    setPast((p) => {
      const updated = [...p, cloneDiagram(prev)];
      return updated.length > MAX_HISTORY ? updated.slice(updated.length - MAX_HISTORY) : updated;
    });
    setFuture([]);
    setDiagram(next);
  }, []);

  const undo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setFuture((f) => [cloneDiagram(diagramRef.current), ...f].slice(0, MAX_HISTORY));
      setDiagram(previous);
      setSelectedId(null);
      return prevPast.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setPast((p) => [...p, cloneDiagram(diagramRef.current)].slice(-MAX_HISTORY));
      setDiagram(next);
      setSelectedId(null);
      return prevFuture.slice(1);
    });
  }, []);

  const selectedElement = useMemo(
    () => diagram.elements.find((el) => el.id === selectedId) ?? null,
    [diagram.elements, selectedId]
  );

  const snapPoint = useCallback(
    (x: number, y: number): { x: number; y: number } => {
      const clampedX = clamp(x, 0, 1000);
      const clampedY = clamp(y, 0, 1000);
      if (!snapToGrid) {
        return { x: round2(clampedX), y: round2(clampedY) };
      }
      const step = DRILL_DIAGRAM_GRID_STEP;
      return {
        x: clamp(Math.round(clampedX / step) * step, 0, 1000),
        y: clamp(Math.round(clampedY / step) * step, 0, 1000),
      };
    },
    [snapToGrid]
  );

  const getScenePoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * W;
    const svgY = ((clientY - rect.top) / rect.height) * H;
    return {
      x: clamp(svgX, 0, 1000),
      y: clamp(fromSvgY(svgY), 0, 1000),
    };
  }, []);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    const next: DrillDiagram = {
      ...diagramRef.current,
      elements: diagramRef.current.elements.filter((el) => el.id !== selectedId),
    };
    commitDiagram(next);
    setSelectedId(null);
  }, [commitDiagram, selectedId]);

  const duplicateSelected = useCallback(() => {
    if (!selectedId) return;
    const current = diagramRef.current;
    if (current.elements.length >= DRILL_DIAGRAM_MAX_ELEMENTS) {
      setError(`Osiągnięto limit ${DRILL_DIAGRAM_MAX_ELEMENTS} elementów.`);
      return;
    }
    const target = current.elements.find((el) => el.id === selectedId);
    if (!target) return;
    const copyId = createId();
    const copy: DrillDiagramElement =
      target.type === "arrow"
        ? {
            ...target,
            id: copyId,
            x: clamp(target.x + 30, 0, 1000),
            y: clamp(target.y + 30, 0, 1000),
            points: target.points.map((pt) => ({
              x: clamp(pt.x + 30, 0, 1000),
              y: clamp(pt.y + 30, 0, 1000),
            })),
          }
        : {
            ...target,
            id: copyId,
            x: clamp(target.x + 35, 0, 1000),
            y: clamp(target.y + 35, 0, 1000),
          };
    commitDiagram({
      ...current,
      elements: [...current.elements, copy],
    });
    setSelectedId(copyId);
  }, [commitDiagram, selectedId]);

  const finishDraftArrow = useCallback(() => {
    if (draftArrowPoints.length < 2) {
      setDraftArrowPoints([]);
      return;
    }
    const current = diagramRef.current;
    if (current.elements.length >= DRILL_DIAGRAM_MAX_ELEMENTS) {
      setError(`Osiągnięto limit ${DRILL_DIAGRAM_MAX_ELEMENTS} elementów.`);
      setDraftArrowPoints([]);
      return;
    }
    const arrowId = createId();
    const arrow: DrillArrowElement = {
      id: arrowId,
      type: "arrow",
      kind: arrowKind,
      x: draftArrowPoints[0].x,
      y: draftArrowPoints[0].y,
      rotation: 0,
      scale: 1,
      points: draftArrowPoints,
    };
    commitDiagram({
      ...current,
      elements: [...current.elements, arrow],
    });
    setDraftArrowPoints([]);
    setSelectedId(arrowId);
    setTool("select");
  }, [arrowKind, commitDiagram, draftArrowPoints]);

  const updateSelected = useCallback(
    (updater: (el: DrillDiagramElement) => DrillDiagramElement) => {
      if (!selectedId) return;
      const current = diagramRef.current;
      const next: DrillDiagram = {
        ...current,
        elements: current.elements.map((el) => (el.id === selectedId ? updater(el) : el)),
      };
      commitDiagram(next);
    },
    [commitDiagram, selectedId]
  );

  // Skróty klawiaturowe: Delete, Escape, Undo/Redo, przesuwanie strzałkami
  useEffect(() => {
    if (confirmReplace) return;
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT";
      if (isInput) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }

      if (event.key === "Escape") {
        if (draftArrowPoints.length > 0) {
          setDraftArrowPoints([]);
        } else if (selectedId) {
          setSelectedId(null);
        }
        return;
      }

      if (event.key === "Enter" && draftArrowPoints.length >= 2) {
        event.preventDefault();
        finishDraftArrow();
        return;
      }

      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        event.preventDefault();
        deleteSelected();
        return;
      }

      if (selectedId && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        const step = event.shiftKey ? 25 : 5;
        const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
        const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
        const current = diagramRef.current;
        const next: DrillDiagram = {
          ...current,
          elements: current.elements.map((el) => {
            if (el.id !== selectedId) return el;
            if (el.type === "arrow") {
              return {
                ...el,
                x: clamp(el.x + dx, 0, 1000),
                y: clamp(el.y + dy, 0, 1000),
                points: el.points.map((pt) => ({
                  x: clamp(pt.x + dx, 0, 1000),
                  y: clamp(pt.y + dy, 0, 1000),
                })),
              };
            }
            return {
              ...el,
              x: clamp(el.x + dx, 0, 1000),
              y: clamp(el.y + dy, 0, 1000),
            };
          }),
        };
        commitDiagram(next);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    commitDiagram,
    confirmReplace,
    deleteSelected,
    draftArrowPoints.length,
    finishDraftArrow,
    redo,
    selectedId,
    undo,
  ]);

  function handleCanvasPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    const rawPoint = getScenePoint(event.clientX, event.clientY);
    if (!rawPoint) return;
    const point = snapPoint(rawPoint.x, rawPoint.y);

    if (tool === "select") {
      setSelectedId(null);
      return;
    }

    setError(null);
    if (tool === "arrow") {
      setDraftArrowPoints((prev) => {
        if (prev.length >= DRILL_DIAGRAM_MAX_ARROW_POINTS) return prev;
        return [...prev, point];
      });
      return;
    }

    const current = diagramRef.current;
    if (current.elements.length >= DRILL_DIAGRAM_MAX_ELEMENTS) {
      setError(`Osiągnięto limit ${DRILL_DIAGRAM_MAX_ELEMENTS} elementów.`);
      return;
    }

    const id = createId();
    let newElement: DrillDiagramElement;
    if (tool === "player") {
      const playerCount = current.elements.filter(
        (el) => el.type === "player" && el.team === playerTeam
      ).length;
      newElement = {
        id,
        type: "player",
        team: playerTeam,
        label: playerTeam === "coach" ? "T" : playerTeam === "gk" ? "B" : String(playerCount + 1),
        x: point.x,
        y: point.y,
        rotation: 0,
        scale: 1,
      };
    } else if (tool === "zone") {
      newElement = {
        id,
        type: "zone",
        width: 220,
        height: 220,
        color: "neutral",
        x: point.x,
        y: point.y,
        rotation: 0,
        scale: 1,
      };
    } else if (tool === "text") {
      newElement = {
        id,
        type: "text",
        text: "Strefa gry",
        x: point.x,
        y: point.y,
        rotation: 0,
        scale: 1,
      };
    } else if (SIMPLE_TOOLS.has(tool)) {
      newElement = {
        id,
        type: tool as DrillSimpleElementType,
        x: point.x,
        y: point.y,
        rotation: 0,
        scale: 1,
      };
    } else {
      return;
    }

    commitDiagram({
      ...current,
      elements: [...current.elements, newElement],
    });
    setSelectedId(id);
  }

  function handleCanvasDoubleClick() {
    if (tool === "arrow" && draftArrowPoints.length >= 2) {
      finishDraftArrow();
    }
  }

  function handleElementPointerDown(
    event: ReactPointerEvent<SVGGElement>,
    element: DrillDiagramElement
  ) {
    if (tool !== "select") return;
    event.stopPropagation();
    const rawPoint = getScenePoint(event.clientX, event.clientY);
    if (!rawPoint) return;

    setSelectedId(element.id);
    svgRef.current?.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      mode: "move",
      elementId: element.id,
      startX: rawPoint.x,
      startY: rawPoint.y,
      originX: element.x,
      originY: element.y,
      originPoints: element.type === "arrow" ? element.points.map((pt) => ({ ...pt })) : undefined,
      baseDiagram: cloneDiagram(diagramRef.current),
      moved: false,
    };
  }

  function handleRotateStart(
    event: ReactPointerEvent<SVGGElement>,
    element: DrillDiagramElement
  ) {
    event.stopPropagation();
    svgRef.current?.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      mode: "rotate",
      elementId: element.id,
      centerX: element.x,
      centerY: toSvgY(element.y),
      baseDiagram: cloneDiagram(diagramRef.current),
      moved: false,
    };
  }

  function handleCanvasPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const rawPoint = getScenePoint(event.clientX, event.clientY);
    if (!rawPoint) return;

    if (drag.mode === "move") {
      const dx = rawPoint.x - drag.startX;
      const dy = rawPoint.y - drag.startY;
      if (Math.hypot(dx, dy) > 2) drag.moved = true;
      const snapped = snapPoint(drag.originX + dx, drag.originY + dy);
      const deltaX = snapped.x - drag.originX;
      const deltaY = snapped.y - drag.originY;

      setDiagram((current) => ({
        ...current,
        elements: current.elements.map((el) => {
          if (el.id !== drag.elementId) return el;
          if (el.type === "arrow" && drag.originPoints) {
            return {
              ...el,
              x: clamp(snapped.x, 0, 1000),
              y: clamp(snapped.y, 0, 1000),
              points: drag.originPoints.map((pt) => ({
                x: clamp(round2(pt.x + deltaX), 0, 1000),
                y: clamp(round2(pt.y + deltaY), 0, 1000),
              })),
            };
          }
          return {
            ...el,
            x: snapped.x,
            y: snapped.y,
          };
        }),
      }));
      return;
    }

    // Obrót
    drag.moved = true;
    const svgY = toSvgY(rawPoint.y);
    const angle = (Math.atan2(svgY - drag.centerY, rawPoint.x - drag.centerX) * 180) / Math.PI + 90;
    const normalized = Math.round(((angle + 540) % 360) - 180);
    setDiagram((current) => ({
      ...current,
      elements: current.elements.map((el) =>
        el.id === drag.elementId ? { ...el, rotation: normalized } : el
      ),
    }));
  }

  function handleCanvasPointerUp(event: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    svgRef.current?.releasePointerCapture?.(event.pointerId);
    dragRef.current = null;
    if (drag.moved) {
      setPast((p) => {
        const updated = [...p, drag.baseDiagram];
        return updated.length > MAX_HISTORY ? updated.slice(updated.length - MAX_HISTORY) : updated;
      });
      setFuture([]);
    }
  }

  function handlePitchChange(pitch: DrillPitch) {
    if (pitch === diagram.pitch) return;
    commitDiagram({ ...diagramRef.current, pitch });
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const { imagePath, imageUrl } = await exportAndUploadDrillDiagram(diagramRef.current);
      onSave({
        imagePath,
        imageUrl,
        diagram: cloneDiagram(diagramRef.current),
      });
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Nie udało się zapisać schematu."));
    } finally {
      setSaving(false);
    }
  }

  const zones = diagram.elements.filter((el) => el.type === "zone");
  const arrows = diagram.elements.filter((el) => el.type === "arrow");
  const rest = diagram.elements.filter((el) => el.type !== "zone" && el.type !== "arrow");
  const orderedElements = [...zones, ...arrows, ...rest];

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Edytor schematu ćwiczenia"
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col overscroll-contain bg-background text-foreground"
      style={{
        paddingBottom: "env(safe-area-inset-bottom)",
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
      }}
    >
      {/* Komunikat na telefonie w pionie */}
      <div className="hidden h-full flex-col items-center justify-center gap-4 p-6 text-center max-sm:portrait:flex">
        <RotateCw className="size-12 text-primary" aria-hidden="true" />
        <h2 className="font-heading text-2xl font-bold uppercase tracking-wide">
          Obróć telefon
        </h2>
        <p className="max-w-xs text-sm text-muted-foreground">
          Edytor schematów działa najwygodniej w poziomie, gdzie widać całe boisko i pasek narzędzi.
          W zainstalowanej aplikacji upewnij się, że masz włączone obracanie ekranu.
        </p>
        <button
          type="button"
          onClick={handleCloseEditor}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border-2 border-foreground bg-background px-4 font-heading text-sm uppercase tracking-wide shadow-[2px_2px_0_0_var(--foreground)]"
        >
          <X className="size-4" aria-hidden="true" />
          Zamknij
        </button>
      </div>

      {/* Potwierdzenie zastąpienia grafiki wgranej ręcznie */}
      {confirmReplace ? (
        <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center max-sm:portrait:hidden">
          <div className="max-w-md space-y-4 rounded-lg border-2 border-foreground bg-card p-6 shadow-[4px_4px_0_0_var(--foreground)]">
            <h2 className="font-heading text-xl font-bold uppercase tracking-wide">
              Zastąpić obecną grafikę?
            </h2>
            <p className="text-sm text-muted-foreground">
              Ten blok ma grafikę wgraną ręcznie (bez edytowalnego schematu). Narysowanie nowego schematu zastąpi ją po zapisaniu.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="min-h-10 rounded-md border-2 border-foreground/30 bg-background px-4 font-heading text-xs uppercase tracking-wide"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={() => setConfirmReplace(false)}
                className="min-h-10 rounded-md border-2 border-foreground bg-primary px-4 font-heading text-xs uppercase tracking-wide text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)]"
              >
                Narysuj nowy schemat
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col max-sm:portrait:hidden">
          {/* Górny pasek narzędzi w stylu FORMY */}
          <header className="flex shrink-0 flex-wrap items-center gap-1.5 border-b-2 border-foreground bg-card px-2 py-1.5 sm:gap-2 sm:px-3 sm:py-2 [@media(max-height:500px)]:h-12 [@media(max-height:500px)]:flex-nowrap [@media(max-height:500px)]:overflow-x-auto [@media(max-height:500px)]:py-0.5">
            <button
              type="button"
              onClick={handleCloseEditor}
              aria-label="Zamknij edytor schematu"
              title="Zamknij edytor schematu"
              className="inline-flex size-10 shrink-0 items-center justify-center gap-1.5 rounded-md border-2 border-foreground/30 bg-background font-heading text-xs uppercase tracking-wide hover:border-foreground sm:w-auto sm:px-2.5 [@media(max-height:500px)]:size-10 [@media(max-height:500px)]:px-0"
            >
              <X className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline [@media(max-height:500px)]:hidden">Anuluj</span>
            </button>

            <label className="inline-flex shrink-0 items-center gap-1.5">
              <span className="sr-only">Tło boiska</span>
              <select
                value={diagram.pitch}
                onChange={(event) => handlePitchChange(event.target.value as DrillPitch)}
                aria-label="Tło boiska"
                title="Tło boiska"
                className="min-h-10 rounded-md border-2 border-foreground/30 bg-background px-2 font-heading text-base uppercase tracking-wide focus:border-foreground sm:text-xs"
              >
                {DRILL_PITCHES.map((pitch) => (
                  <option key={pitch} value={pitch}>
                    {DRILL_PITCH_LABELS[pitch]}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setSnapToGrid((prev) => !prev)}
              aria-pressed={snapToGrid}
              aria-label="Przyciąganie do siatki"
              title="Przyciąganie do siatki"
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md border-2 px-2.5 font-heading text-xs uppercase tracking-wide [@media(max-height:500px)]:hidden ${
                snapToGrid
                  ? "border-foreground bg-accent text-foreground shadow-[2px_2px_0_0_var(--foreground)]"
                  : "border-foreground/30 bg-background text-muted-foreground"
              }`}
            >
              <Grid className="size-4" aria-hidden="true" />
              <span className="hidden md:inline">Siatka</span>
            </button>

            <button
              type="button"
              onClick={() => setShowLegend((prev) => !prev)}
              aria-pressed={showLegend}
              aria-label="Pokaż lub ukryj legendę strzałek"
              title="Legenda strzałek"
              className={`inline-flex size-10 shrink-0 items-center justify-center gap-1.5 rounded-md border-2 font-heading text-xs uppercase tracking-wide ${
                showLegend
                  ? "border-foreground bg-accent text-foreground"
                  : "border-foreground/30 bg-background text-muted-foreground"
              }`}
            >
              <Info className="size-4" aria-hidden="true" />
            </button>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={past.length === 0}
                onClick={undo}
                aria-label="Cofnij"
                title="Cofnij"
                className="flex size-10 items-center justify-center rounded-md border-2 border-foreground/30 bg-background disabled:opacity-40"
              >
                <Undo2 className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={future.length === 0}
                onClick={redo}
                aria-label="Ponów"
                title="Ponów"
                className="flex size-10 items-center justify-center rounded-md border-2 border-foreground/30 bg-background disabled:opacity-40"
              >
                <Redo2 className="size-4" aria-hidden="true" />
              </button>
            </div>

            {selectedElement && (
              <button
                type="button"
                aria-expanded={propsDrawerOpen}
                aria-label="Właściwości elementu"
                title="Właściwości elementu"
                onClick={() => setPropsDrawerOpen((open) => !open)}
                className="hidden size-10 shrink-0 items-center justify-center rounded-md border-2 border-foreground bg-accent text-foreground [@media(max-height:500px)]:inline-flex"
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
              </button>
            )}

            <span className="hidden font-mono text-xs text-muted-foreground lg:inline [@media(max-height:500px)]:hidden">
              {diagram.elements.length}/{DRILL_DIAGRAM_MAX_ELEMENTS}
            </span>

            <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
              {error && (
                <span role="alert" className="max-w-52 truncate font-mono text-xs text-destructive">
                  {error}
                </span>
              )}
              {canFullscreen && (
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={isFullscreen ? "Wyjdź z pełnego ekranu" : "Pełny ekran"}
                  title={isFullscreen ? "Wyjdź z pełnego ekranu" : "Pełny ekran"}
                  className="flex size-10 items-center justify-center rounded-md border-2 border-foreground/30 bg-background hover:border-foreground"
                >
                  {isFullscreen ? (
                    <Minimize2 className="size-4" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="size-4" aria-hidden="true" />
                  )}
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                aria-label="Zapisz schemat"
                title="Zapisz schemat"
                onClick={() => void handleSave()}
                className="inline-flex size-10 items-center justify-center gap-1.5 rounded-md border-2 border-foreground bg-primary font-heading text-xs uppercase tracking-wide text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] disabled:opacity-50 sm:w-auto sm:px-3.5 [@media(max-height:500px)]:size-10 [@media(max-height:500px)]:px-0"
              >
                {saving ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="size-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline [@media(max-height:500px)]:hidden">
                  {saving ? "Zapisywanie…" : "Zapisz schemat"}
                </span>
              </button>
            </div>
          </header>

          {/* Obszar roboczy: pasek narzędzi + boisko */}
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <aside
              aria-label="Narzędzia schematu"
              className="flex w-14 shrink-0 flex-col items-center gap-1 overflow-y-auto overscroll-contain border-r-2 border-foreground bg-card p-1 sm:w-16 [@media(max-height:500px)]:w-14"
            >
              {TOOL_ORDER.map((item) => {
                const isActive = tool === item;
                const label = item === "select" ? "Zaznacz i przesuń" : DRILL_ELEMENT_LABELS[item];
                return (
                  <button
                    key={item}
                    type="button"
                    aria-label={label}
                    aria-pressed={isActive}
                    title={label}
                    onClick={() => {
                      setTool(item);
                      showToolHint(item, label);
                      if (item !== "arrow") {
                        setDraftArrowPoints([]);
                      }
                    }}
                    className={`flex size-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border-2 text-xs leading-none sm:h-auto sm:min-h-11 sm:w-full sm:px-1 sm:py-1 [@media(max-height:500px)]:size-11 [@media(max-height:500px)]:p-0 ${
                      isActive
                        ? "border-foreground bg-primary text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)]"
                        : "border-foreground/15 bg-background text-foreground hover:border-foreground/60"
                    }`}
                  >
                    <ToolFlatIcon type={item} />
                    <span className="hidden truncate font-heading text-xs uppercase sm:block [@media(max-height:500px)]:hidden">
                      {item === "select"
                        ? "Wybierz"
                        : item === "mini_goal"
                          ? "Mini"
                          : item === "mannequin"
                            ? "Manek."
                            : DRILL_ELEMENT_LABELS[item].slice(0, 7)}
                    </span>
                  </button>
                );
              })}
            </aside>

            <main className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-muted/60">
              {/* Podpis wybranego narzędzia po kliknięciu, gdy pasek boczny pokazuje same ikony */}
              {toolHint && (
                <div
                  role="status"
                  aria-live="polite"
                  className="pointer-events-none absolute left-2 top-2 z-10 flex items-center gap-1.5 rounded-md border-2 border-foreground bg-card px-2.5 py-1 text-foreground shadow-[2px_2px_0_0_var(--foreground)] sm:hidden [@media(max-height:500px)]:flex"
                >
                  <ToolFlatIcon type={toolHint.tool} />
                  <span className="font-heading text-xs font-bold uppercase tracking-wide">
                    {toolHint.label}
                  </span>
                </div>
              )}

              {/* Kontekstowy pasek opcji: stały na wyższych ekranach, wysuwany z prawej na niskich */}
              {(tool === "player" || tool === "arrow" || selectedElement) && (
                <div
                  className={`${
                    propsDrawerOpen
                      ? "[@media(max-height:500px)]:flex"
                      : "[@media(max-height:500px)]:hidden"
                  } flex shrink-0 flex-wrap items-center gap-2 border-b-2 border-foreground/20 bg-card px-3 py-1.5 [@media(max-height:500px)]:absolute [@media(max-height:500px)]:inset-y-0 [@media(max-height:500px)]:right-0 [@media(max-height:500px)]:z-20 [@media(max-height:500px)]:w-64 [@media(max-height:500px)]:flex-col [@media(max-height:500px)]:items-stretch [@media(max-height:500px)]:overflow-y-auto [@media(max-height:500px)]:border-b-0 [@media(max-height:500px)]:border-l-2 [@media(max-height:500px)]:border-foreground [@media(max-height:500px)]:p-3 [@media(max-height:500px)]:shadow-[-4px_0_0_0_var(--foreground)]`}
                >
                  <div className="hidden items-center justify-between border-b-2 border-foreground/15 pb-2 [@media(max-height:500px)]:flex">
                    <span className="font-heading text-sm uppercase">Właściwości</span>
                    <button
                      type="button"
                      aria-label="Zamknij panel właściwości"
                      onClick={() => setPropsDrawerOpen(false)}
                      className="flex size-9 items-center justify-center rounded-md border-2 border-foreground/20"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                  {tool === "player" && !selectedElement && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-heading text-xs uppercase text-muted-foreground">
                        Drużyna:
                      </span>
                      {DRILL_PLAYER_TEAMS.map((team) => (
                        <button
                          key={team}
                          type="button"
                          aria-pressed={playerTeam === team}
                          onClick={() => setPlayerTeam(team)}
                          className={`min-h-8 rounded border-2 px-2 font-heading text-xs uppercase ${
                            playerTeam === team
                              ? "border-foreground bg-foreground text-background"
                              : "border-foreground/25 bg-background"
                          }`}
                        >
                          {DRILL_PLAYER_TEAM_LABELS[team]}
                        </button>
                      ))}
                    </div>
                  )}

                  {tool === "arrow" && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {DRILL_ARROW_KINDS.map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          aria-pressed={arrowKind === kind}
                          onClick={() => setArrowKind(kind)}
                          className={`min-h-8 rounded border-2 px-2 font-heading text-xs uppercase ${
                            arrowKind === kind
                              ? "border-foreground bg-foreground text-background"
                              : "border-foreground/25 bg-background"
                          }`}
                        >
                          {DRILL_ARROW_KIND_LABELS[kind]}
                        </button>
                      ))}
                      {draftArrowPoints.length > 0 && (
                        <>
                          <span className="font-mono text-xs text-muted-foreground">
                            Punkty: {draftArrowPoints.length}
                          </span>
                          <button
                            type="button"
                            disabled={draftArrowPoints.length < 2}
                            onClick={finishDraftArrow}
                            className="min-h-8 rounded border-2 border-foreground bg-primary px-2.5 font-heading text-xs uppercase text-primary-foreground disabled:opacity-40"
                          >
                            Gotowe
                          </button>
                          <button
                            type="button"
                            onClick={() => setDraftArrowPoints([])}
                            className="min-h-8 rounded border-2 border-foreground/30 bg-background px-2 font-heading text-xs uppercase"
                          >
                            Anuluj
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {selectedElement && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedElement.type === "player" && (
                        <>
                          <div className="flex items-center gap-1">
                            {DRILL_PLAYER_TEAMS.map((team) => (
                              <button
                                key={team}
                                type="button"
                                aria-label={`Drużyna: ${DRILL_PLAYER_TEAM_LABELS[team]}`}
                                aria-pressed={selectedElement.team === team}
                                onClick={() =>
                                  updateSelected((el) =>
                                    el.type === "player" ? { ...el, team } : el
                                  )
                                }
                                className={`min-h-9 rounded border-2 px-2 font-heading text-xs uppercase ${
                                  selectedElement.team === team
                                    ? "border-foreground bg-foreground text-background"
                                    : "border-foreground/25 bg-background"
                                }`}
                              >
                                {team === "gk" ? "BR" : team === "coach" ? "T" : team.toUpperCase()}
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            maxLength={4}
                            value={selectedElement.label ?? ""}
                            onChange={(event) =>
                              updateSelected((el) =>
                                el.type === "player"
                                  ? { ...el, label: event.target.value || undefined }
                                  : el
                              )
                            }
                            placeholder="Nr"
                            aria-label="Numer lub litera zawodnika"
                            className="min-h-9 w-16 rounded border-2 border-foreground/30 bg-background px-2 text-center font-mono text-base focus:border-foreground sm:text-xs"
                          />
                        </>
                      )}

                      {selectedElement.type === "text" && (
                        <input
                          type="text"
                          maxLength={80}
                          value={selectedElement.text}
                          onChange={(event) =>
                            updateSelected((el) =>
                              el.type === "text"
                                ? { ...el, text: event.target.value.slice(0, 80) || " " }
                                : el
                            )
                          }
                          aria-label="Treść etykiety tekstowej"
                          className="min-h-9 w-44 rounded border-2 border-foreground/30 bg-background px-2 text-base focus:border-foreground sm:text-xs"
                        />
                      )}

                      {selectedElement.type === "zone" && (
                        <select
                          value={selectedElement.color ?? "neutral"}
                          aria-label="Kolor strefy"
                          onChange={(event) =>
                            updateSelected((el) =>
                              el.type === "zone"
                                ? { ...el, color: event.target.value as DrillZoneColor }
                                : el
                            )
                          }
                          className="min-h-9 rounded border-2 border-foreground/30 bg-background px-2 text-base sm:text-xs"
                        >
                          {DRILL_ZONE_COLORS.map((color) => (
                            <option key={color} value={color}>
                              {DRILL_ZONE_COLOR_LABELS[color]}
                            </option>
                          ))}
                        </select>
                      )}

                      {selectedElement.type === "arrow" && (
                        <select
                          value={selectedElement.kind}
                          aria-label="Rodzaj strzałki"
                          onChange={(event) =>
                            updateSelected((el) =>
                              el.type === "arrow"
                                ? { ...el, kind: event.target.value as DrillArrowKind }
                                : el
                            )
                          }
                          className="min-h-9 rounded border-2 border-foreground/30 bg-background px-2 text-base sm:text-xs"
                        >
                          {DRILL_ARROW_KINDS.map((kind) => (
                            <option key={kind} value={kind}>
                              {DRILL_ARROW_KIND_LABELS[kind]}
                            </option>
                          ))}
                        </select>
                      )}

                      <button
                        type="button"
                        onClick={duplicateSelected}
                        aria-label="Duplikuj element"
                        className="inline-flex min-h-8 items-center gap-1 rounded border-2 border-foreground/30 bg-background px-2 font-heading text-xs uppercase hover:border-foreground"
                      >
                        <Copy className="size-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Duplikuj</span>
                      </button>

                      <button
                        type="button"
                        onClick={deleteSelected}
                        aria-label="Usuń element"
                        className="inline-flex min-h-8 items-center gap-1 rounded border-2 border-destructive/40 bg-background px-2 font-heading text-xs uppercase text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Usuń</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Boisko SVG 16:10 */}
              <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden overscroll-contain p-1 sm:p-2">
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${W} ${H}`}
                  className="max-h-full w-auto max-w-full select-none rounded-md border-2 border-foreground shadow-[3px_3px_0_0_var(--foreground)] [@media(max-height:500px)]:h-full [@media(max-height:500px)]:w-auto"
                  style={{
                    aspectRatio: "16 / 10",
                    touchAction: "none",
                    overscrollBehavior: "contain",
                  }}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  onDoubleClick={handleCanvasDoubleClick}
                  aria-label="Boisko do rysowania schematu"
                >
                  <PitchBackgroundSvg pitch={diagram.pitch} />

                  {orderedElements.map((element) => (
                    <DiagramElementSvg
                      key={element.id}
                      element={element}
                      selected={element.id === selectedId}
                      onPointerDown={handleElementPointerDown}
                      onRotateStart={handleRotateStart}
                    />
                  ))}

                  {draftArrowPoints.length > 0 && (
                    <g pointerEvents="none">
                      {draftArrowPoints.length >= 2 && (
                        <path
                          d={buildArrowPathD(draftArrowPoints, arrowKind)}
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth={4}
                          strokeLinecap="round"
                          strokeDasharray={arrowKind === "run" ? "10 7" : undefined}
                        />
                      )}
                      {draftArrowPoints.map((pt, idx) => (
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
                  )}

                  {showLegend && (arrows.length > 0 || tool === "arrow") && <ArrowLegendSvg />}
                </svg>
              </div>
            </main>
          </div>
        </div>
      )}
    </div>
  );
}
