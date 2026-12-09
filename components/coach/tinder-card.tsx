"use client";

// Karta oceny w stylu „przesuń w bok”: prawo = powyżej (+), lewo = słabiej (−),
// góra = typowo (0), dół = nieobecność. Używana w panelu trenera i w demo na stronie.

import { useRef, useState } from "react";
import Image from "next/image";
import { markLabel, type Mark, type SquadPlayer } from "@/components/coach/data";
import { cn } from "@/lib/utils";

export type TinderCardPlayer = Pick<SquadPlayer, "firstName" | "lastName" | "jerseyNumber" | "role"> & {
  avatarUrl?: string | null;
  isGuest?: boolean;
};

export function TinderCard({
  player,
  index,
  total,
  currentMark,
  disabled,
  allowAbsence = true,
  onSwipeLeft,
  onSwipeRight,
  onSwipeUp,
  onSwipeDown,
  hint = false,
}: {
  player: TinderCardPlayer;
  index: number;
  total: number;
  currentMark?: Mark;
  disabled?: boolean;
  allowAbsence?: boolean;
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
  onSwipeUp: () => void;
  onSwipeDown?: () => void;
  /** Jednorazowa animacja „przesuń mnie” dla osób, które widzą kartę pierwszy raz (np. w demo). */
  hint?: boolean;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const fullName = `${player.firstName} ${player.lastName}`;
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [flyDirection, setFlyDirection] = useState<"left" | "right" | "up" | "down" | null>(null);

  const startPos = useRef({ x: 0, y: 0 });

  function handlePointerDown(e: React.PointerEvent) {
    if (flyDirection || disabled) return;
    setIsDragging(true);
    startPos.current = { x: e.clientX, y: e.clientY };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!isDragging || flyDirection || disabled) return;
    const dx = e.clientX - startPos.current.x;
    const dy = e.clientY - startPos.current.y;
    setDrag({ x: dx, y: dy });
  }

  const distance = Math.hypot(drag.x, drag.y);
  const angle = (Math.atan2(drag.y, drag.x) * 180) / Math.PI;

  let activeDirection: "left" | "right" | "up" | "down" | null = null;
  if (distance > 22) {
    if (angle >= -145 && angle <= -35) {
      activeDirection = "up";
    } else if (angle >= 35 && angle <= 145) {
      activeDirection = "down";
    } else if (angle > -35 && angle < 35) {
      activeDirection = "right";
    } else {
      activeDirection = "left";
    }
  }

  function handlePointerUp() {
    if (!isDragging || flyDirection || disabled) return;
    setIsDragging(false);

    const threshold = 70;

    if (distance >= threshold && activeDirection) {
      if (activeDirection === "right") {
        setFlyDirection("right");
        setTimeout(onSwipeRight, 200);
        return;
      }
      if (activeDirection === "left") {
        setFlyDirection("left");
        setTimeout(onSwipeLeft, 200);
        return;
      }
      if (activeDirection === "up") {
        setFlyDirection("up");
        setTimeout(onSwipeUp, 200);
        return;
      }
      if (activeDirection === "down" && allowAbsence && onSwipeDown) {
        setDrag({ x: 0, y: 0 });
        onSwipeDown();
        return;
      }
    }

    setDrag({ x: 0, y: 0 });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (flyDirection || disabled) return;
    const fly = (direction: "left" | "right" | "up", action: () => void) => {
      e.preventDefault();
      setFlyDirection(direction);
      setTimeout(action, 200);
    };
    if (e.key === "ArrowRight") fly("right", onSwipeRight);
    else if (e.key === "ArrowLeft") fly("left", onSwipeLeft);
    else if (e.key === "ArrowUp") fly("up", onSwipeUp);
    else if (e.key === "ArrowDown" && allowAbsence && onSwipeDown) {
      e.preventDefault();
      onSwipeDown();
    }
  }

  const stampStrength = Math.min(Math.max((distance - 20) / 55, 0), 1);
  const opacityLeft = activeDirection === "left" ? stampStrength : 0;
  const opacityRight = activeDirection === "right" ? stampStrength : 0;
  const opacityUp = activeDirection === "up" ? stampStrength : 0;
  const opacityDown = allowAbsence && activeDirection === "down" ? stampStrength : 0;

  let transformStyle = "";
  let opacityStyle = 1;

  if (flyDirection === "left") {
    transformStyle = "translate3d(-130%, 0, 0) rotate(-20deg)";
    opacityStyle = 0;
  } else if (flyDirection === "right") {
    transformStyle = "translate3d(130%, 0, 0) rotate(20deg)";
    opacityStyle = 0;
  } else if (flyDirection === "up") {
    transformStyle = "translate3d(0, -90px, 0) scale(0.85)";
    opacityStyle = 0;
  } else {
    const isVerticalMove = activeDirection === "up" || activeDirection === "down";
    const rotate = isVerticalMove ? drag.x * 0.02 : drag.x * 0.08;
    transformStyle = `translate3d(${drag.x}px, ${drag.y}px, 0) rotate(${rotate}deg)`;
  }

  let borderGlow = "border-foreground/20";
  if (opacityLeft > 0.2) borderGlow = "border-minus shadow-[0_0_25px_rgba(239,68,68,0.4)]";
  else if (opacityRight > 0.2) borderGlow = "border-plus shadow-[0_0_25px_rgba(34,197,94,0.4)]";
  else if (opacityUp > 0.2) borderGlow = "border-zero shadow-[0_0_25px_rgba(234,179,8,0.45)]";
  else if (opacityDown > 0.2) borderGlow = "border-foreground shadow-[0_0_20px_rgba(0,0,0,0.3)]";

  return (
    <div className="relative mx-auto flex h-[360px] w-full max-w-sm items-center justify-center select-none touch-none sm:h-[400px]">
      <div className="absolute inset-x-2 inset-y-2 rounded-2xl border-2 border-foreground/10 bg-muted/70 opacity-50" />

      <div
        ref={cardRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        tabIndex={disabled ? -1 : 0}
        role="group"
        aria-roledescription="karta oceny"
        aria-label={
          allowAbsence
            ? `${fullName}. Strzałka w prawo: powyżej, w lewo: słabiej, w górę: typowo, w dół: nieobecność.`
            : `${fullName}. Strzałka w prawo: powyżej, w lewo: słabiej, w górę: typowo.`
        }
        data-score-highlight={
          opacityLeft > 0.2 ? "minus" : opacityRight > 0.2 ? "plus" : opacityUp > 0.2 ? "zero" : undefined
        }
        style={{
          transform: transformStyle,
          opacity: opacityStyle,
          transition: isDragging ? "none" : "transform 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.2s ease-out",
        }}
        className={cn(
          "relative flex h-full w-full cursor-grab flex-col justify-between overflow-hidden rounded-2xl border-4 bg-card p-5 shadow-[6px_6px_0_0_var(--foreground)] outline-none focus-visible:ring-4 focus-visible:ring-ring/50 active:cursor-grabbing sm:p-6",
          borderGlow,
          hint && !isDragging && !flyDirection && drag.x === 0 && drag.y === 0 && "swipe-hint",
          disabled && "cursor-default active:cursor-default"
        )}
      >
        <div
          style={{ opacity: opacityLeft }}
          className="pointer-events-none absolute top-6 right-6 rotate-12 rounded-lg border-4 border-minus bg-background/95 px-4 py-1.5 text-xl font-black tracking-widest text-minus uppercase shadow-md"
        >
          Słabiej (−)
        </div>

        <div
          style={{ opacity: opacityRight }}
          data-score-label="plus"
          className="pointer-events-none absolute top-6 left-6 -rotate-12 rounded-lg border-4 border-plus bg-background/95 px-4 py-1.5 text-xl font-black tracking-widest text-plus uppercase shadow-md"
        >
          Powyżej (+)
        </div>

        <div
          style={{ opacity: opacityUp }}
          data-score-label="zero"
          className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 text-center rounded-xl border-4 border-zero bg-background/95 p-3 text-xl font-black tracking-widest text-zero uppercase shadow-xl z-20"
        >
          Typowy poziom (0)
        </div>

        {allowAbsence && (
          <div
            style={{ opacity: opacityDown }}
            className="pointer-events-none absolute top-6 inset-x-8 text-center rounded-lg border-4 border-foreground bg-background/95 py-2 text-sm font-black tracking-widest text-foreground uppercase shadow-md"
          >
            Nieobecność (↓)
          </div>
        )}

        <div className="flex items-center justify-between border-b border-border/80 pb-3">
          <span className="shrink-0 whitespace-nowrap rounded-full bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-bold text-primary uppercase">
            Zawodnik {index + 1} / {total}
          </span>
          <span className="font-mono text-[11px] font-medium text-muted-foreground">
            {disabled ? "Tryb tylko do odczytu" : "Przesuń w dowolną stronę"}
          </span>
        </div>

        <div className="my-auto flex flex-col items-center text-center">
          <div className="relative size-24 sm:size-28">
            <div className="grid size-full place-items-center rounded-full border-4 border-foreground bg-muted font-heading text-4xl shadow-[3px_3px_0_0_var(--foreground)] overflow-hidden">
              {player.avatarUrl ? (
                <Image
                  src={player.avatarUrl}
                  alt={fullName}
                  fill
                  sizes="112px"
                  className="size-full object-cover"
                />
              ) : (
                <span>
                  {player.firstName[0]}
                  {player.lastName[0]}
                </span>
              )}
            </div>

            <span className="absolute -right-1 -bottom-1 grid size-8 place-items-center rounded-full bg-primary font-mono text-xs font-bold text-primary-foreground shadow-sm z-10">
              #{player.jerseyNumber}
            </span>
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-center gap-1.5">
              <h2 className="font-heading text-3xl leading-tight tracking-tight sm:text-4xl">
                {fullName}
              </h2>
              {player.isGuest && (
                <span className="rounded bg-amber-500/15 border border-amber-600/30 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:text-amber-300 uppercase">
                  Gość
                </span>
              )}
            </div>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              {player.role} · ocena względem własnej normy
            </p>
          </div>
        </div>

        <div className="border-t border-border/80 pt-2.5 text-center text-[11px] text-muted-foreground">
          {currentMark ? (
            <p className="text-foreground">
              Wystawiona ocena: <span className="font-bold underline">{markLabel(currentMark)}</span>
            </p>
          ) : (
            <p>{disabled ? "Brak wpisu" : "Brak oceny — przeciągnij lub użyj przycisku"}</p>
          )}
        </div>
      </div>
    </div>
  );
}
