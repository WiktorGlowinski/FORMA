"use client";

import { useCallback, useState } from "react";
import { Lightbulb } from "lucide-react";
import { FeedbackDialog } from "@/components/feedback/feedback-dialog";

/**
 * Boczny przycisk „Propozycja”, umieszczony pod przyciskiem „Zgłoś błąd”
 * (który jest wyśrodkowany w pionie przy prawej krawędzi ekranu).
 */
export function SuggestionWidget() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Zaproponuj zmianę"
        title="Zaproponuj zmianę lub nową funkcję"
        className="fixed right-0 top-[calc(50%+4.75rem)] z-50 rounded-l-xl border-2 border-r-0 border-foreground bg-card px-2 py-4 text-foreground shadow-[3px_3px_0_0_var(--foreground)] transition hover:bg-muted"
      >
        <Lightbulb className="size-5 text-primary" />
        <span className="mt-2 block [writing-mode:vertical-rl] font-mono text-[10px] font-bold uppercase">Propozycja</span>
      </button>
      {open && <FeedbackDialog kind="suggestion" onClose={close} />}
    </>
  );
}
