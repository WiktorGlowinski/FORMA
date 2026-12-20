"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PrintLayout } from "@/components/session-plans/print-utils";

const LAYOUT_LABEL: Record<PrintLayout, string> = {
  forma: "Układ FORMA",
  pzpn: "Układ PZPN",
};

/**
 * Pasek nad dokumentem (niewidoczny na wydruku): powrót do edytora, wybór układu
 * i drukowanie. Ustawia tytuł karty, który przeglądarka podpowiada jako nazwę PDF.
 */
export function PrintToolbar({
  trainingId,
  layout,
  layouts,
  documentTitle,
  autoPrint,
}: {
  trainingId: string;
  layout: PrintLayout;
  layouts: PrintLayout[];
  documentTitle: string;
  autoPrint: boolean;
}) {
  const printedRef = useRef(false);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = documentTitle;
    return () => {
      document.title = previousTitle;
    };
  }, [documentTitle]);

  useEffect(() => {
    if (!autoPrint || printedRef.current) return;
    printedRef.current = true;
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled) window.print();
    });
    return () => {
      cancelled = true;
    };
  }, [autoPrint]);

  return (
    <div className="print-hide mx-auto mb-4 flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-3">
      <BackLink href={`/trener/${trainingId}/konspekt`}>Wróć do konspektu</BackLink>

      <div className="flex flex-wrap items-center gap-2">
        {layouts.length > 1 && (
          <nav aria-label="Układ dokumentu" className="flex gap-1.5">
            {layouts.map((option) => (
              <Link
                key={option}
                href={`/trener/${trainingId}/konspekt/druk?uklad=${option}`}
                replace
                aria-current={option === layout ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-10 items-center rounded-md border-2 px-3 font-heading text-xs uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  option === layout
                    ? "border-foreground bg-secondary font-bold text-foreground"
                    : "border-foreground/15 text-muted-foreground hover:border-foreground hover:text-foreground"
                )}
              >
                {LAYOUT_LABEL[option]}
              </Link>
            ))}
          </nav>
        )}

        <Button
          type="button"
          onClick={() => window.print()}
          className="lift h-10 gap-2 border-2 border-foreground px-4 font-heading text-xs uppercase tracking-wider shadow-[2px_2px_0_0_var(--foreground)]"
        >
          <Printer className="size-4" />
          Drukuj / zapisz PDF
        </Button>
      </div>
    </div>
  );
}
