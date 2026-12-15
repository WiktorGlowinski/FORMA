import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

export function CardCta({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 flex items-center justify-between gap-3 border-t-2 border-foreground/10 pt-4">
      <span className="font-heading text-sm font-bold tracking-wider uppercase transition-colors group-hover:text-primary">
        {children}
      </span>
      <span className="grid size-8 place-items-center rounded-md border-2 border-foreground bg-background shadow-[2px_2px_0_0_var(--foreground)] transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </div>
  );
}
