import { PHONE } from "@/components/landing/copy";
import { PitchMark } from "@/components/landing/mark";
import { CARD_CLASS, SectionIntro } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

export function PhoneSection() {
  return (
    <section id="telefon" className="scroll-mt-24 grid gap-8 lg:grid-cols-2 lg:items-center" aria-labelledby="telefon-tytul">
      <div className="min-w-0">
        <SectionIntro id="telefon-tytul" intro={{ eyebrow: PHONE.eyebrow, title: PHONE.title, lead: PHONE.text }} />
        <ol className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
          {PHONE.steps.map((step, index) => (
            <li key={step.title} className={cn(CARD_CLASS, "p-4")}>
              <p className="font-mono text-xs font-bold text-primary">{String(index + 1).padStart(2, "0")}</p>
              <h3 className="mt-1 font-heading text-xl tracking-tight">{step.title}</h3>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex justify-center">
        <div
          role="img"
          aria-label={PHONE.mock.label}
          className="relative w-full max-w-[16rem] rounded-[2rem] border-2 border-foreground/30 bg-card p-3 shadow-[4px_4px_0_0_var(--foreground)]"
        >
          <div className="mx-auto h-1.5 w-16 rounded-full bg-foreground/20" />
          <div className="mow-stripes mt-3 flex min-h-[22rem] flex-col rounded-[1.4rem] p-3">
            <p className="text-center font-mono text-xs font-bold text-chalk">17:52</p>
            <div className="mt-4 rounded-xl border-2 border-foreground/20 bg-card p-3 text-foreground">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5 font-bold tracking-wide uppercase">
                  <PitchMark className="size-4 text-primary" />
                  {PHONE.mock.app}
                </span>
                <span>{PHONE.mock.time}</span>
              </div>
              <p className="mt-2 text-sm font-semibold">{PHONE.mock.title}</p>
              <p className="text-sm">{PHONE.mock.body}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
