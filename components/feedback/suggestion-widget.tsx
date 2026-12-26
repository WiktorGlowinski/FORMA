"use client";

import { useCallback, useState } from "react";
import { Lightbulb } from "lucide-react";
import { FeedbackDialog } from "@/components/feedback/feedback-dialog";

type WidgetVariant = "floating" | "menu";
type DesktopBreakpoint = "sm" | "md";

/**
 * Boczny przycisk „Propozycja”, umieszczony pod przyciskiem „Zgłoś błąd”
 * (który jest wyśrodkowany w pionie przy prawej krawędzi ekranu).
 */
export function SuggestionWidget({
  variant = "floating",
  desktopBreakpoint = "sm",
}: {
  variant?: WidgetVariant;
  desktopBreakpoint?: DesktopBreakpoint;
} = {}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const triggerClassName =
    variant === "menu"
      ? "flex min-h-10 w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left font-heading text-sm uppercase tracking-wide text-foreground transition hover:bg-muted active:scale-[0.99]"
      : `floating-edge-widget ${desktopBreakpoint === "md" ? "hidden md:flex" : "hidden sm:flex"} [@media(max-height:500px)]:hidden fixed right-0 top-[calc(50%+4.75rem)] z-50 flex-col rounded-l-xl border-2 border-r-0 border-foreground bg-card px-2 py-4 text-foreground shadow-[3px_3px_0_0_var(--foreground)] transition hover:bg-muted`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Zaproponuj zmianę"
        title="Zaproponuj zmianę lub nową funkcję"
        className={triggerClassName}
      >
        <Lightbulb className={variant === "menu" ? "size-4 shrink-0 text-primary" : "size-5 text-primary"} />
        <span className={variant === "menu" ? "font-semibold" : "mt-2 block whitespace-nowrap [writing-mode:vertical-rl] font-mono text-[10px] font-bold uppercase"}>Propozycja</span>
      </button>
      {open && <FeedbackDialog kind="suggestion" onClose={close} />}
    </>
  );
}
