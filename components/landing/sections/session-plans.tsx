import Link from "next/link";
import { ArrowRight, Copy, FileUp, Library, PenTool, Printer, Target, type LucideIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SESSION_PLANS, type SessionPlanPointIcon } from "@/components/landing/copy";
import { CARD_CLASS, ExampleBadge, SectionIntro } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

const ICONS: Record<SessionPlanPointIcon, LucideIcon> = {
  library: Library,
  copy: Copy,
  "pen-tool": PenTool,
  "file-up": FileUp,
  printer: Printer,
  target: Target,
};

export function SessionPlansSection() {
  const { intro, points, footnote, mock } = SESSION_PLANS;

  return (
    <section id="konspekty" className="scroll-mt-24 grid gap-8 lg:grid-cols-2 lg:items-start" aria-labelledby="konspekty-tytul">
      <div className="min-w-0">
        <SectionIntro id="konspekty-tytul" intro={intro} />
        <ul className="mt-6 space-y-4 text-sm leading-6">
          {points.map((point) => {
            const Icon = ICONS[point.icon];
            return (
              <li key={point.icon} className="flex gap-3">
                <Icon className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{point.text}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 text-xs leading-5 text-muted-foreground">{footnote}</p>
      </div>

      <div className="min-w-0">
        <article className={cn(CARD_CLASS, "p-5 sm:p-6")} aria-label={mock.label}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs tracking-[0.14em] text-muted-foreground uppercase">Konspekt treningu</p>
              <h3 className="mt-1 font-heading text-2xl leading-tight tracking-tight break-words">{mock.header}</h3>
            </div>
            <ExampleBadge>{mock.badge}</ExampleBadge>
          </div>
          <p className="mt-3 rounded-md border-2 border-foreground/15 px-3 py-2 text-sm font-medium">{mock.goal}</p>

          <ol className="mt-4 space-y-3">
            {mock.parts.map((part, index) => (
              <li key={part.title} className="rounded-md border-2 border-foreground/15 p-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-heading text-lg tracking-wide uppercase">{part.title}</p>
                  <span className="rounded-md border-2 border-foreground/20 px-2 py-0.5 font-mono text-xs font-bold">
                    {part.minutes}’
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{part.block}</p>
                {index === 1 && <DrillDiagramMock label={mock.diagramLabel} legend={mock.legend} />}
              </li>
            ))}
          </ol>
        </article>

        <Link
          href="/demo"
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "mt-4 h-auto min-h-11 max-w-full border-2 border-foreground/20 px-5 py-2 text-base whitespace-normal transition-transform hover:-translate-y-0.5 hover:border-foreground hover:bg-accent hover:shadow-[4px_4px_0_0_var(--foreground)] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
          )}
        >
          {mock.cta}
          <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

/** Mały, statyczny schemat ćwiczenia w stylu edytora schematów. Wszystko w inline SVG. */
function DrillDiagramMock({ label, legend }: { label: string; legend: { dribble: string; pass: string } }) {
  return (
    <figure className="mt-3">
      <svg viewBox="0 0 240 140" role="img" aria-label={label} className="w-full rounded-md border-2 border-foreground/20">
        <defs>
          <marker id="landing-pass-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="var(--chalk)" />
          </marker>
        </defs>
        <rect width="240" height="140" fill="var(--pitch)" />
        <g fill="none" stroke="var(--chalk)" strokeOpacity="0.55" strokeWidth="1.5">
          <rect x="8" y="8" width="224" height="124" />
          <line x1="120" y1="8" x2="120" y2="132" />
          <circle cx="120" cy="70" r="18" />
          <rect x="8" y="44" width="22" height="52" />
          <rect x="210" y="44" width="22" height="52" />
        </g>
        {/* Stożki */}
        <g fill="var(--bib)" stroke="var(--foreground)" strokeWidth="1">
          <path d="M92 36 l6 12 h-12 z" />
          <path d="M150 100 l6 12 h-12 z" />
        </g>
        {/* Prowadzenie piłki: linia falista */}
        <path
          d="M46 104 q10 -14 20 0 t20 0 t20 0 t20 0"
          fill="none"
          stroke="var(--chalk)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Podanie: linia prosta ze strzałką */}
        <line x1="150" y1="88" x2="196" y2="46" stroke="var(--chalk)" strokeWidth="2.2" markerEnd="url(#landing-pass-arrow)" />
        {/* Zawodnicy */}
        <g stroke="var(--foreground)" strokeWidth="1.2">
          <circle cx="40" cy="104" r="7" fill="var(--chalk)" />
          <circle cx="146" cy="92" r="7" fill="var(--chalk)" />
          <circle cx="200" cy="40" r="7" fill="var(--chalk)" />
          <circle cx="176" cy="104" r="7" fill="var(--bib)" />
        </g>
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <svg viewBox="0 0 28 8" className="h-2 w-7" aria-hidden="true">
            <path d="M1 4 q3.5 -4 7 0 t7 0 t7 0" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          {legend.dribble}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg viewBox="0 0 28 8" className="h-2 w-7" aria-hidden="true">
            <line x1="1" y1="4" x2="24" y2="4" stroke="currentColor" strokeWidth="1.6" />
            <path d="M22 1 L27 4 L22 7 z" fill="currentColor" />
          </svg>
          {legend.pass}
        </span>
      </figcaption>
    </figure>
  );
}
