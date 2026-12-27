import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { HERO } from "@/components/landing/copy";
import { CornerFlag, PitchArt } from "@/components/landing/mark";
import { ScrollLink } from "@/components/landing/sections/scroll-link";
import { CARD_CLASS } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

export function HeroSection() {
  return (
    <section className="group/hero relative overflow-hidden">
      <PitchLines />
      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-end lg:py-24">
        <div className="min-w-0">
          <p className="text-sm font-medium tracking-[0.18em] text-primary uppercase">{HERO.eyebrow}</p>
          <h1 className="mt-4 max-w-xl font-heading text-5xl leading-[1.05] font-semibold tracking-wide text-balance uppercase sm:text-6xl lg:text-7xl">
            {HERO.title}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted-foreground">{HERO.lead}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/demo"
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-12 px-5 text-base transition-transform hover:-translate-y-0.5 hover:shadow-[4px_4px_0_0_var(--foreground)]",
              )}
            >
              {HERO.primaryCta}
              <ArrowRight className="transition-transform group-hover/hero:translate-x-0.5" />
            </Link>
            <ScrollLink
              target="skala"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-12 cursor-pointer border-2 border-foreground/20 px-5 text-base transition-transform hover:-translate-y-0.5 hover:border-foreground hover:bg-accent hover:shadow-[4px_4px_0_0_var(--foreground)]",
              )}
            >
              {HERO.secondaryCta}
            </ScrollLink>
          </div>
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="Co jest w Formie">
            {HERO.chips.map((chip) => (
              <li key={chip.target}>
                <ScrollLink
                  target={chip.target}
                  className="inline-flex min-h-10 items-center rounded-md border-2 border-foreground/15 bg-card px-3 font-mono text-xs font-bold tracking-wide text-foreground transition duration-150 hover:-translate-y-0.5 hover:border-foreground hover:text-primary hover:shadow-[2px_2px_0_0_var(--foreground)] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  {chip.label}
                </ScrollLink>
              </li>
            ))}
          </ul>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {HERO.cards.map((card) => (
              <article key={card.title} className={cn(CARD_CLASS, "px-4 py-4")}>
                <h2 className="font-heading text-2xl tracking-tight">{card.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{card.text}</p>
              </article>
            ))}
          </div>
        </div>

        <aside className="group/board relative">
          <div className="mow-stripes relative overflow-hidden rounded-md border-2 border-foreground/25 p-3 transition duration-200 group-hover/board:-translate-y-1 group-hover/board:shadow-[6px_6px_0_0_var(--foreground)] sm:p-4">
            <CornerFlag className="pointer-events-none absolute top-1 left-2 z-10 h-14 w-10 text-chalk" />
            <div className="relative bg-chalk/92">
              <PitchArt className="w-full text-pitch transition-colors duration-200 group-hover/board:text-pitch-deep" />
              <p className="graphic-text-outline absolute top-1/2 left-1/2 w-[34%] -translate-x-1/2 -translate-y-1/2 text-center font-heading text-[0.9625rem] leading-tight tracking-[0.05em] text-black uppercase sm:text-[1.1rem]">
                {HERO.boardLabel}
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">{HERO.boardNote}</p>
        </aside>
      </div>
    </section>
  );
}

function PitchLines() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-8 bottom-0 overflow-hidden">
      <div className="absolute top-6 right-[-8%] h-40 w-40 rounded-full border border-dashed border-foreground/15" />
      <div className="absolute top-16 right-[2%] h-px w-56 bg-foreground/15" />
    </div>
  );
}
