"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Accessibility, Moon, Sun, ZoomIn, X } from "lucide-react";

const THEME_STORAGE_KEY = "forma-theme";
const ZOOM_STORAGE_KEY = "forma-zoom";
const LEGACY_READABILITY_STORAGE_KEY = "forma-readability";
const COLOR_VISION_STORAGE_KEY = "forma-color-vision";
const PREFERENCE_CHANGE_EVENT = "forma-preference-change";
const MIN_ZOOM = 0.8;
const MAX_ZOOM = 1.6;
const DEFAULT_ZOOM = 1;

type ColorVisionMode = "high-contrast" | "red-green" | "blue-blind";

const COLOR_VISION_MODES: {
  id: ColorVisionMode;
  label: string;
}[] = [
  { id: "high-contrast", label: "Wysoki kontrast" },
  { id: "red-green", label: "Zaburzenia czerwono-zielone" },
  { id: "blue-blind", label: "Zaburzenia niebieskiego" },
];

function isColorVisionMode(value: string | null | undefined): value is ColorVisionMode {
  return COLOR_VISION_MODES.some((option) => option.id === value);
}

function subscribeToPreferences(onChange: () => void) {
  window.addEventListener(PREFERENCE_CHANGE_EVENT, onChange);
  return () => window.removeEventListener(PREFERENCE_CHANGE_EVENT, onChange);
}

function getThemeSnapshot() {
  return document.documentElement.classList.contains("darktheme");
}

function getZoomSnapshot() {
  const zoomLevel = Number(document.documentElement.dataset.zoomLevel);
  return Number.isFinite(zoomLevel) ? zoomLevel : DEFAULT_ZOOM;
}

function getColorVisionSnapshot(): ColorVisionMode | null {
  const mode = document.documentElement.dataset.colorVision;
  return isColorVisionMode(mode) ? mode : null;
}

function getServerThemeSnapshot() {
  return false;
}

function getServerZoomSnapshot() {
  return DEFAULT_ZOOM;
}

function getServerColorVisionSnapshot() {
  return null;
}

function clampZoomLevel(zoomLevel: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoomLevel * 10) / 10));
}

function applyColorVisionMode(mode: ColorVisionMode | null) {
  const root = document.documentElement;
  if (mode) {
    root.dataset.colorVision = mode;
  } else {
    delete root.dataset.colorVision;
  }
}

function applyZoomLevel(zoomLevel: number) {
  const root = document.documentElement;
  root.dataset.zoomLevel = zoomLevel.toFixed(1);
  root.style.fontSize = `${zoomLevel * 100}%`;
  root.style.setProperty("--accessibility-text-9px", `${9 * zoomLevel}px`);
  root.style.setProperty("--accessibility-text-10px", `${10 * zoomLevel}px`);
  root.style.setProperty("--accessibility-text-11px", `${11 * zoomLevel}px`);
  root.classList.toggle("readability-mode", zoomLevel > DEFAULT_ZOOM);
}

export function ThemeToggle() {
  const [isOpen, setIsOpen] = useState(false);
  const [isAtPageBottom, setIsAtPageBottom] = useState(false);
  const [isZoomSliderOpen, setIsZoomSliderOpen] = useState(false);
  const [isColorVisionOptionsOpen, setIsColorVisionOptionsOpen] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const zoomButtonRef = useRef<HTMLButtonElement>(null);
  const colorVisionButtonRef = useRef<HTMLButtonElement>(null);
  const isDark = useSyncExternalStore(
    subscribeToPreferences,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );
  const zoomLevel = useSyncExternalStore(
    subscribeToPreferences,
    getZoomSnapshot,
    getServerZoomSnapshot,
  );
  const colorVisionMode = useSyncExternalStore(
    subscribeToPreferences,
    getColorVisionSnapshot,
    getServerColorVisionSnapshot,
  );

  useEffect(() => {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    const savedZoom = window.localStorage.getItem(ZOOM_STORAGE_KEY);
    const savedReadability = window.localStorage.getItem(
      LEGACY_READABILITY_STORAGE_KEY,
    );
    const parsedZoom = savedZoom ? Number(savedZoom) : Number.NaN;
    const initialZoom = Number.isFinite(parsedZoom)
      ? clampZoomLevel(parsedZoom)
      : savedReadability === "enabled"
        ? 1.5
        : DEFAULT_ZOOM;
    const savedColorVision = window.localStorage.getItem(COLOR_VISION_STORAGE_KEY);
    const initialColorVision = isColorVisionMode(savedColorVision)
      ? savedColorVision
      : null;

    document.documentElement.classList.toggle("darktheme", savedTheme === "dark");
    applyZoomLevel(initialZoom);
    applyColorVisionMode(initialColorVision);
    window.localStorage.setItem(ZOOM_STORAGE_KEY, initialZoom.toFixed(1));
    window.dispatchEvent(new Event(PREFERENCE_CHANGE_EVENT));
  }, []);

  useEffect(() => {
    let frame = 0;

    function updatePosition() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        if (maxScroll <= 0 || window.scrollY === 0) {
          setIsAtPageBottom(false);
        } else if (isAtPageBottom) {
          if (window.scrollY <= maxScroll - 120) setIsAtPageBottom(false);
        } else if (maxScroll - window.scrollY <= 24) {
          setIsAtPageBottom(true);
        }
      });
    }

    updatePosition();
    window.addEventListener("scroll", updatePosition, { passive: true });
    window.addEventListener("resize", updatePosition);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", updatePosition);
      window.removeEventListener("resize", updatePosition);
    };
  }, [isAtPageBottom]);

  useEffect(() => {
    if (isOpen) {
      document.documentElement.dataset.a11yOpen = "true";
    } else {
      delete document.documentElement.dataset.a11yOpen;
    }

    return () => {
      delete document.documentElement.dataset.a11yOpen;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    function closeOutside(event: PointerEvent) {
      if (!widgetRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setIsZoomSliderOpen(false);
        setIsColorVisionOptionsOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (isZoomSliderOpen) {
        setIsZoomSliderOpen(false);
        zoomButtonRef.current?.focus();
      } else if (isColorVisionOptionsOpen) {
        setIsColorVisionOptionsOpen(false);
        colorVisionButtonRef.current?.focus();
      } else {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isColorVisionOptionsOpen, isOpen, isZoomSliderOpen]);

  function toggleTheme() {
    const nextIsDark = !isDark;
    document.documentElement.classList.toggle("darktheme", nextIsDark);
    window.localStorage.setItem(THEME_STORAGE_KEY, nextIsDark ? "dark" : "light");
    window.dispatchEvent(new Event(PREFERENCE_CHANGE_EVENT));
  }

  function updateZoom(zoomValue: number) {
    const nextZoom = clampZoomLevel(zoomValue);
    applyZoomLevel(nextZoom);
    window.localStorage.setItem(ZOOM_STORAGE_KEY, nextZoom.toFixed(1));
    window.dispatchEvent(new Event(PREFERENCE_CHANGE_EVENT));
  }

  function toggleColorVisionMode(mode: ColorVisionMode) {
    const nextMode = colorVisionMode === mode ? null : mode;
    applyColorVisionMode(nextMode);
    if (nextMode) {
      window.localStorage.setItem(COLOR_VISION_STORAGE_KEY, nextMode);
    } else {
      window.localStorage.removeItem(COLOR_VISION_STORAGE_KEY);
    }
    window.dispatchEvent(new Event(PREFERENCE_CHANGE_EVENT));
  }

  const controlButtonClass =
    "a11y-control-option relative inline-flex size-[40px] shrink-0 items-center justify-center rounded-full border-2 border-foreground/30 bg-background text-foreground shadow-[2px_2px_0_0_var(--foreground)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
  const isPreferenceCustomized =
    isDark || zoomLevel !== DEFAULT_ZOOM || colorVisionMode !== null;

  return (
    <div
      ref={widgetRef}
      className="a11y-dock fixed bottom-[max(16px,env(safe-area-inset-bottom))] left-[16px] z-[70] flex items-center"
      data-dock={isAtPageBottom ? "top" : "bottom"}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setIsOpen((open) => !open);
          setIsZoomSliderOpen(false);
          setIsColorVisionOptionsOpen(false);
        }}
        aria-label="Ustawienia dostępności"
        aria-expanded={isOpen}
        aria-controls="accessibility-controls"
        title="Ustawienia dostępności"
        data-state={isOpen ? "open" : "closed"}
        className="a11y-trigger relative z-20 grid size-[48px] shrink-0 place-items-center rounded-full border-2 border-foreground bg-card text-foreground shadow-[3px_3px_0_0_var(--foreground)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {isPreferenceCustomized && (
            <span className="absolute -top-0.5 -right-0.5 size-[10px] rounded-full border border-foreground bg-bib" />
        )}
        <Accessibility
            className={`a11y-trigger-icon size-[20px] transition-transform duration-200 ${
              isOpen ? "rotate-90 opacity-0" : "rotate-0 opacity-100"
            }`}
        />
        <X
            className={`a11y-trigger-icon absolute size-[20px] transition-transform duration-200 ${
              isOpen ? "rotate-0 opacity-100" : "-rotate-90 opacity-0"
            }`}
        />
      </button>
      <div
        id="accessibility-controls"
        role="group"
        aria-label="Opcje dostępności"
        data-state={isOpen ? "open" : "closed"}
        aria-hidden={!isOpen}
        inert={!isOpen}
        className="a11y-controls absolute left-[32px] top-1/2 z-10 flex -translate-y-1/2 items-center gap-[6px] rounded-full border-2 border-foreground bg-card p-[6px] shadow-[3px_3px_0_0_var(--foreground)]"
      >
        <div className="a11y-option">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Włącz jasny motyw" : "Włącz ciemny motyw"}
              title={isDark ? "Włącz jasny motyw" : "Włącz ciemny motyw"}
              aria-pressed={isDark}
              className={controlButtonClass}
            >
              {isDark ? (
                <Sun className="size-[20px]" />
              ) : (
                <Moon className="size-[20px]" />
              )}
            </button>
        </div>
        <div className="a11y-option">
          <button
              ref={zoomButtonRef}
            type="button"
              onClick={() => {
                setIsColorVisionOptionsOpen(false);
                setIsZoomSliderOpen((open) => !open);
              }}
              aria-label="Powiększenie tekstu"
              title="Powiększenie tekstu"
              aria-expanded={isZoomSliderOpen}
              aria-controls="accessibility-zoom-slider"
              className={controlButtonClass}
          >
              <ZoomIn className="size-[20px]" />
          </button>
          <div
              id="accessibility-zoom-slider"
              data-state={isZoomSliderOpen ? "open" : "closed"}
              aria-hidden={!isZoomSliderOpen}
              inert={!isZoomSliderOpen}
              className="a11y-subpanel border-2 border-foreground bg-card text-foreground shadow-[3px_3px_0_0_var(--foreground)]"
              style={{
                boxSizing: "border-box",
                width: "min(291px, calc(100vw - 32px))",
                height: 124,
                padding: 15.6,
                borderRadius: 6.5,
                fontSize: 20.8,
              }}
          >
              <div
                className="flex items-center justify-between"
                style={{ gap: 10, marginBottom: 10 }}
              >
                <label
                  htmlFor="accessibility-zoom"
                  className="font-semibold"
                  style={{ fontSize: 18.2, lineHeight: "26px" }}
                >
                  Powiększenie
                </label>
                <output
                  htmlFor="accessibility-zoom"
                  className="rounded border border-foreground/30 bg-background font-mono font-bold text-foreground"
                  style={{
                    padding: "2.6px 7.8px",
                    borderRadius: 5,
                    fontSize: 15.6,
                    lineHeight: "20.8px",
                  }}
                >
                  {zoomLevel.toFixed(1)}×
                </output>
              </div>
              <input
                id="accessibility-zoom"
                type="range"
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.1}
                value={zoomLevel}
                aria-valuetext={`${zoomLevel.toFixed(1)}×`}
                onChange={(event) => updateZoom(Number(event.currentTarget.value))}
                className="w-full cursor-pointer accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{ display: "block", height: 26 }}
              />
              <div
                aria-hidden="true"
                className="flex justify-between font-medium text-muted-foreground"
                style={{ marginTop: 5, fontSize: 15.6, lineHeight: "20.8px" }}
              >
                <span>0.8×</span>
                <span>1.6×</span>
              </div>
          </div>
        </div>
        <div className="a11y-option">
          <button
              ref={colorVisionButtonRef}
            type="button"
              onClick={() => {
                setIsZoomSliderOpen(false);
                setIsColorVisionOptionsOpen((open) => !open);
              }}
              aria-label="Korekcja widzenia barw"
              title="Korekcja widzenia barw"
              aria-expanded={isColorVisionOptionsOpen}
              aria-controls="accessibility-color-vision-options"
              className={`${controlButtonClass} ${
                colorVisionMode ? "border-primary" : ""
              }`}
          >
              <span className="color-wheel-icon" aria-hidden="true" />
          </button>
          <div
              id="accessibility-color-vision-options"
              role="group"
              aria-label="Tryby korekcji widzenia barw"
              data-state={isColorVisionOptionsOpen ? "open" : "closed"}
              aria-hidden={!isColorVisionOptionsOpen}
              inert={!isColorVisionOptionsOpen}
              className="a11y-subpanel space-y-2 rounded-lg border-2 border-foreground bg-card p-2 text-foreground shadow-[3px_3px_0_0_var(--foreground)]"
          >
              {COLOR_VISION_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => toggleColorVisionMode(mode.id)}
                  aria-pressed={colorVisionMode === mode.id}
                  className={`min-h-10 w-full rounded-md border-2 px-3 py-2 text-left text-sm font-bold transition focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                    colorVisionMode === mode.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-foreground/30 bg-background hover:border-foreground"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
        </div>
      </div>
    </div>
  );
}
