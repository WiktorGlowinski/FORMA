"use client";

import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { X } from "lucide-react";

const FOCUSABLE_SELECTOR = [
  "input:not([disabled]):not([type='hidden'])",
  "textarea:not([disabled])",
  "select:not([disabled])",
  "button:not([disabled])",
  "a[href]",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

const FIRST_FIELD_SELECTOR = [
  "input:not([disabled]):not([type='hidden'])",
  "textarea:not([disabled])",
  "select:not([disabled])",
].join(", ");

export interface SheetDialogProps {
  open?: boolean;
  title: ReactNode;
  titleId?: string;
  onClose: () => void;
  children: ReactNode;
  headerExtra?: ReactNode;
  footer?: ReactNode;
  maxWidthClassName?: string;
  closeDisabled?: boolean;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  closeLabel?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function SheetDialog({
  open = true,
  title,
  titleId,
  onClose,
  children,
  headerExtra,
  footer,
  maxWidthClassName = "sm:max-w-xl",
  closeDisabled = false,
  closeOnBackdrop = true,
  closeOnEscape = true,
  closeLabel = "Zamknij",
  returnFocusRef,
}: SheetDialogProps) {
  const generatedId = useId();
  const headingId = titleId ?? generatedId;
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  const closeOnEscapeRef = useRef(closeOnEscape);

  useEffect(() => {
    onCloseRef.current = onClose;
    closeDisabledRef.current = closeDisabled;
    closeOnEscapeRef.current = closeOnEscape;
  }, [closeDisabled, closeOnEscape, onClose]);

  useEffect(() => {
    if (!open) return;

    const returnFocusEl =
      returnFocusRef?.current && returnFocusRef.current.offsetParent !== null
        ? returnFocusRef.current
        : null;
    previousFocusRef.current =
      returnFocusEl ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const panel = panelRef.current;
    const focusTimer = window.setTimeout(() => {
      if (!panel) return;
      const preferred = panel.querySelector<HTMLElement>(FIRST_FIELD_SELECTOR);
      const fallback = panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      const target = preferred ?? fallback ?? panel;
      if (!panel.contains(document.activeElement)) {
        target.focus();
      }
    }, 0);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (closeOnEscapeRef.current && !closeDisabledRef.current) {
          event.stopPropagation();
          onCloseRef.current();
        }
        return;
      }
      if (event.key === "Tab" && panel) {
        const focusable = Array.from(
          panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      const prev =
        returnFocusEl && returnFocusEl.isConnected && returnFocusEl.offsetParent !== null
          ? returnFocusEl
          : previousFocusRef.current;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [open, returnFocusRef]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-background/80 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          closeOnBackdrop &&
          !closeDisabled
        ) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`flex h-dvh w-full flex-col overflow-hidden bg-card outline-none sm:h-auto sm:max-h-[85dvh] sm:rounded-2xl sm:border-2 sm:border-foreground/20 sm:shadow-[4px_4px_0_0_var(--foreground)] ${maxWidthClassName}`}
      >
        <div
          className="shrink-0 border-b-2 border-foreground/15 bg-card px-4 pb-3 sm:px-5 sm:pt-4"
          style={{
            paddingTop: "max(0.75rem, env(safe-area-inset-top))",
            paddingLeft: "max(1rem, env(safe-area-inset-left))",
            paddingRight: "max(1rem, env(safe-area-inset-right))",
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <h2
              id={headingId}
              className="min-w-0 font-heading text-2xl uppercase leading-tight"
            >
              {title}
            </h2>
            <button
              type="button"
              aria-label={closeLabel}
              disabled={closeDisabled}
              onClick={onClose}
              className="flex size-11 shrink-0 items-center justify-center rounded-lg border-2 border-foreground/20 bg-card hover:border-foreground disabled:opacity-50"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          {headerExtra && <div className="mt-3">{headerExtra}</div>}
        </div>

        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5"
          style={{
            paddingLeft: "max(1rem, env(safe-area-inset-left))",
            paddingRight: "max(1rem, env(safe-area-inset-right))",
          }}
        >
          {children}
        </div>

        {footer && (
          <div
            className="shrink-0 border-t-2 border-foreground/15 bg-card px-4 pt-3 sm:px-5 sm:pb-4"
            style={{
              paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))",
              paddingLeft: "max(1rem, env(safe-area-inset-left))",
              paddingRight: "max(1rem, env(safe-area-inset-right))",
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
