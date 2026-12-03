"use client";

import { useCallback, useState } from "react";
import { Mail } from "lucide-react";
import { FeedbackDialog } from "@/components/feedback/feedback-dialog";

/** Przycisk otwierający formularz kontaktowy (wiadomość idzie mailem do zespołu FORMA). */
export function ContactFormButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          className ??
          "inline-flex items-center gap-1.5 rounded-xl border-2 border-foreground bg-primary px-3 py-2 font-heading text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] transition active:scale-95"
        }
      >
        <Mail className="size-4" />
        Formularz kontaktowy
      </button>
      {open && <FeedbackDialog kind="contact" onClose={close} />}
    </>
  );
}
