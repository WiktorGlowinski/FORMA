import { STEPS } from "@/components/landing/copy";
import { CARD_CLASS, SectionIntro } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

export function StepsSection() {
  return (
    <section id="przebieg" className="scroll-mt-24" aria-labelledby="przebieg-tytul">
      <SectionIntro id="przebieg-tytul" intro={STEPS.intro} />
      <ol className="mt-8 grid gap-4 md:grid-cols-3 lg:grid-cols-5">
        {STEPS.items.map((step) => (
          <li key={step.index} className={cn(CARD_CLASS, "p-5")}>
            <span className="font-heading text-5xl text-primary">{step.index}</span>
            <h3 className="mt-4 text-xl font-medium">{step.title}</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
