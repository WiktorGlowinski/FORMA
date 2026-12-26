"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Bug, X } from "lucide-react";
import { submitBugReportAction } from "@/app/actions/bug-reports";

type WidgetVariant = "floating" | "menu";
type DesktopBreakpoint = "sm" | "md";

export function BugReportWidget({
  variant = "floating",
  desktopBreakpoint = "sm",
}: {
  variant?: WidgetVariant;
  desktopBreakpoint?: DesktopBreakpoint;
} = {}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const dialogTitleId = useId();
  const triggerClassName =
    variant === "menu"
      ? "flex min-h-10 w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left font-heading text-sm uppercase tracking-wide text-foreground transition hover:bg-muted active:scale-[0.99]"
      : `floating-edge-widget ${desktopBreakpoint === "md" ? "hidden md:flex" : "hidden sm:flex"} [@media(max-height:500px)]:hidden fixed right-0 top-1/2 z-50 -translate-y-1/2 flex-col rounded-l-xl border-2 border-r-0 border-foreground bg-primary px-2 py-4 text-primary-foreground shadow-[3px_3px_0_0_var(--foreground)]`;

  useEffect(() => {
    if (!open) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("pageUrl", window.location.href);
    data.set("browserInfo", navigator.userAgent);
    setMessage(null);
    startTransition(async () => {
      const result = await submitBugReportAction(data);
      setMessage(result.success ? "Zgłoszenie wysłane. Dziękujemy!" : result.error || "Nie udało się wysłać zgłoszenia.");
      if (result.success) form.reset();
    });
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={triggerClassName} aria-label="Zgłoś błąd">
        <Bug className={variant === "menu" ? "size-4 shrink-0" : "size-5"} />
        <span className={variant === "menu" ? "" : "mt-2 block whitespace-nowrap [writing-mode:vertical-rl] font-mono text-[10px] font-bold uppercase"}>Zgłoś błąd</span>
      </button>
      {open && createPortal(<div
        data-panel-modal
        className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-background/80 p-3 backdrop-blur-sm sm:items-center sm:p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={dialogTitleId}
          className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-foreground bg-card p-4 shadow-[5px_5px_0_0_var(--foreground)] sm:max-h-[calc(100dvh-2rem)] sm:p-6"
        >
          <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-4 flex items-center justify-between gap-3 bg-card px-4 pb-2 pt-4 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase text-primary">Wsparcie FORMA</p>
              <h2 id={dialogTitleId} className="font-heading text-2xl uppercase sm:text-3xl">Zgłoś błąd</h2>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Zamknij" className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-foreground/10 text-muted-foreground transition hover:bg-muted hover:text-foreground">
              <X className="size-5" />
            </button>
          </div>
          <form onSubmit={submit} className="space-y-3">
            <input name="title" required placeholder="Krótki tytuł problemu" className="h-11 w-full rounded-xl border-2 border-foreground/20 bg-background px-3" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><select name="category" className="h-11 w-full rounded-xl border-2 border-foreground/20 bg-background px-3"><option value="bug">Błąd</option><option value="suggestion">Sugestia</option><option value="login">Logowanie</option></select><select name="priority" className="h-11 w-full rounded-xl border-2 border-foreground/20 bg-background px-3"><option value="normal">Normalny</option><option value="high">Wysoki</option><option value="low">Niski</option></select></div>
            <textarea name="description" required minLength={10} placeholder="Opisz, co się stało i jak odtworzyć problem..." className="min-h-32 w-full rounded-xl border-2 border-foreground/20 bg-background p-3" />
            <input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" className="w-full text-sm" />
            {message && <p className="rounded-lg bg-primary/10 p-3 text-sm text-primary">{message}</p>}
            <button disabled={isPending} className="h-11 w-full rounded-xl border-2 border-foreground bg-primary font-heading text-xs font-black uppercase text-primary-foreground">{isPending ? "Wysyłanie..." : "Wyślij zgłoszenie"}</button>
          </form>
        </div>
      </div>, document.body)}
    </>
  );
}
