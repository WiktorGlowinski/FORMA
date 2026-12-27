import { SURVEY } from "@/components/landing/copy";
import { CARD_CLASS, CARD_HOVER_CLASS, SectionIntro } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

export function SurveySection() {
  return (
    <section id="ankieta" className="scroll-mt-24" aria-labelledby="ankieta-tytul">
      <SectionIntro id="ankieta-tytul" intro={SURVEY.intro} />
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SURVEY.questions.map((item) => (
          <li key={item.question} className={cn(CARD_CLASS, CARD_HOVER_CLASS, "flex flex-col p-5")}>
            <h3 className="text-lg leading-snug font-medium">{item.question}</h3>
            <p className="mt-auto flex gap-2 pt-4 text-3xl" aria-hidden="true">
              {item.emoji.map((emoji) => (
                <span key={emoji} className="grid size-12 place-items-center rounded-md border-2 border-foreground/15 bg-background">
                  {emoji}
                </span>
              ))}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">{SURVEY.note}</p>
    </section>
  );
}
