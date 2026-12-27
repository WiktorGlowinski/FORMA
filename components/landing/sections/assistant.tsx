import { ArrowRight, Check, Sparkles } from "lucide-react";
import { ASSISTANT } from "@/components/landing/copy";
import { CARD_CLASS, ExampleBadge, SectionIntro } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

export function AssistantSection() {
  const { intro, mock, points, privacy } = ASSISTANT;

  return (
    <section id="asystent" className="scroll-mt-24" aria-labelledby="asystent-tytul">
      <SectionIntro id="asystent-tytul" intro={intro} />
      <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:items-start">
        <article className={cn(CARD_CLASS, "min-w-0 p-4 sm:p-5")} aria-label={mock.label}>
          <div className="flex items-center justify-between gap-3 border-b-2 border-foreground/10 pb-3">
            <p className="flex items-center gap-2 font-heading text-lg tracking-wide uppercase">
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
              Asystent FORMA
            </p>
            <ExampleBadge>{mock.badge}</ExampleBadge>
          </div>

          <ol className="mt-4 space-y-4">
            {mock.exchanges.map((exchange) => (
              <li key={exchange.question} className="space-y-2">
                <p className="ml-auto w-fit max-w-[85%] rounded-md border-2 border-foreground/15 bg-secondary px-3 py-2 text-sm whitespace-pre-line">
                  <span className="sr-only">Pytanie: </span>
                  {exchange.question}
                </p>
                <div className="w-fit max-w-[90%] rounded-md bg-muted px-3 py-2 text-sm leading-6">
                  <span className="sr-only">Odpowiedź: </span>
                  {exchange.answer}
                  {"list" in exchange && exchange.list && (
                    <ul className="mt-1 space-y-1">
                      {exchange.list.map((item) => (
                        <li key={item} className="flex items-center gap-2 font-mono text-xs">
                          <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  )}
                  {"action" in exchange && exchange.action && (
                    <span className="mt-2 flex w-fit items-center gap-1.5 rounded-lg border-2 border-foreground/20 bg-background px-2.5 py-1 font-mono text-xs font-bold">
                      {exchange.action}
                      <ArrowRight className="size-3" aria-hidden="true" />
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </article>

        <div className="min-w-0">
          <ul className="space-y-4 text-sm leading-6">
            {points.map((point) => (
              <li key={point} className="flex gap-3">
                <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6 rounded-2xl bg-muted/80 p-4">
            <p className="text-xs tracking-[0.14em] text-muted-foreground uppercase">{privacy.title}</p>
            <p className="mt-1 text-sm leading-6">{privacy.text}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
