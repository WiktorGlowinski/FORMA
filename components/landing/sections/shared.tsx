import type { ReactNode } from "react";
import type { SectionIntro as SectionIntroCopy } from "@/components/landing/copy";
import { cn } from "@/lib/utils";

/** Karta w stylu strony głównej (jak karty w #skala i #role). */
export const CARD_CLASS = "print-card rounded-md border-2 border-foreground/15 bg-card";

/** Uniesienie z twardym cieniem po najechaniu, jak w hero. Bez ruchu przy prefers-reduced-motion. */
export const CARD_HOVER_CLASS =
  "transition duration-200 hover:-translate-y-1 hover:border-foreground/40 hover:shadow-[4px_4px_0_0_var(--foreground)] motion-reduce:transition-none motion-reduce:hover:translate-y-0";

export function SectionIntro({
  id,
  intro,
  className,
}: {
  id: string;
  intro: SectionIntroCopy;
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", className)}>
      <p className="text-sm font-medium tracking-[0.16em] text-primary uppercase">{intro.eyebrow}</p>
      <h2 id={id} className="mt-2 font-heading text-4xl tracking-tight text-balance sm:text-5xl">
        {intro.title}
      </h2>
      {intro.lead && <p className="mt-4 text-base leading-7 text-muted-foreground">{intro.lead}</p>}
    </div>
  );
}

/** Mały znacznik przy makietach z wymyślonymi danymi, jak „dane wymyślone” przy profilu Leny Wójcik. */
export function ExampleBadge({ children }: { children: ReactNode }) {
  return (
    <p className="shrink-0 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">{children}</p>
  );
}
