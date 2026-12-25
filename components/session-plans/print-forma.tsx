import Image from "next/image";
import type { SessionPlanPrintData } from "@/app/actions/session-plan-print";
import { PitchMark } from "@/components/landing/mark";
import {
  blocksByPart,
  formatPrintDate,
  formatPrintTime,
  totalMinutes,
} from "@/components/session-plans/print-utils";

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold break-words">{value || "—"}</dd>
    </div>
  );
}

function BlockField({ label, text }: { label: string; text: string | null }) {
  if (!text) return null;
  return (
    <div>
      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-0.5 whitespace-pre-line text-sm print:text-[9pt] print:leading-snug">{text}</p>
    </div>
  );
}

/** Układ FORMA: herb i nazwa klubu, styl Pitch w wersji do druku. */
export function PrintForma({ data }: { data: SessionPlanPrintData }) {
  const { training, plan } = data;
  const parts = blocksByPart(plan.blocks);
  const team = training.ageGroup ? `${training.teamName} · ${training.ageGroup}` : training.teamName;

  return (
    <article
      data-print-layout="forma"
      className="mx-auto w-full max-w-[210mm] space-y-6 rounded-md border-2 border-foreground/20 bg-card p-4 text-foreground sm:p-8 print:max-w-none print:space-y-3 print:rounded-none print:border-0 print:p-0"
    >
      <header className="flex items-start justify-between gap-4 border-b-2 border-foreground pb-4 print:pb-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
            <PitchMark className="size-4" />
            Forma · konspekt treningu
          </p>
          <p className="mt-1 font-heading text-3xl uppercase leading-none tracking-wide break-words print:text-2xl">
            {data.club.name}
          </p>
        </div>
        {data.club.logoUrl && (
          <div className="relative size-16 shrink-0">
            <Image
              src={data.club.logoUrl}
              alt={`Herb ${data.club.name}`}
              fill
              sizes="64px"
              className="object-contain"
            />
          </div>
        )}
      </header>

      <section className="space-y-4 print:space-y-2">
        <h1 className="font-heading text-4xl uppercase leading-none tracking-tight break-words print:text-2xl">
          {training.topic ?? "Trening bez zadanego tematu"}
        </h1>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 print:grid-cols-6 print:gap-y-1">
          <Detail label="Drużyna" value={team} />
          <Detail label="Data" value={formatPrintDate(training.date)} />
          <Detail label="Godzina" value={formatPrintTime(data)} />
          <Detail label="Miejsce" value={data.place} />
          <Detail label="Trener" value={data.coachName} />
          <Detail label="Łączny czas" value={`${totalMinutes(plan.blocks)} min`} />
          {data.assistantCoachName && (
            <Detail label="Asystent" value={data.assistantCoachName} />
          )}
          {plan.sessionNumber !== null && plan.sessionNumber !== undefined && (
            <Detail label="Nr zajęć" value={String(plan.sessionNumber)} />
          )}
          {plan.playerCount !== null && plan.playerCount !== undefined && (
            <Detail label="Liczba zawodników" value={String(plan.playerCount)} />
          )}
        </dl>
        <div className="print-block rounded-md border-2 border-foreground p-3 print:p-2">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-primary">Cel treningu</p>
          <p className="mt-1 whitespace-pre-line font-semibold">{plan.goal || "—"}</p>
        </div>
        {(plan.gameObjective || plan.gamePrinciples || plan.actions) && (
          <div className="print-block grid gap-3 rounded-md border-2 border-foreground/30 p-3 sm:grid-cols-3 print:grid-cols-3 print:p-2">
            <BlockField label="Cel gry" text={plan.gameObjective ?? null} />
            <BlockField label="Zasady gry" text={plan.gamePrinciples ?? null} />
            <BlockField label="Działania" text={plan.actions ?? null} />
          </div>
        )}
      </section>

      {parts.map(({ part, label, blocks }) => (
        <section key={part} className="space-y-3 print:space-y-1.5">
          <h2 className="border-b-2 border-foreground/30 pb-1 font-heading text-xl uppercase tracking-wide print:pb-0.5 print:text-base">
            {label}
          </h2>
          {blocks.length === 0 ? (
            <p className="font-mono text-xs text-muted-foreground">Brak ćwiczeń w tej części.</p>
          ) : (
            <ol className="space-y-3 print:space-y-1.5">
              {blocks.map((block, index) => (
                <li key={block.id} className="print-card space-y-2 rounded-md border-2 border-foreground/30 p-3 print:space-y-1 print:p-2">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-heading text-lg uppercase leading-tight break-words print:text-sm">
                      <span className="mr-2 font-mono text-xs text-muted-foreground">{index + 1}.</span>
                      {block.title}
                    </h3>
                    {block.durationMin !== null && (
                      <span className="shrink-0 rounded-md border-2 border-foreground px-2 py-0.5 font-mono text-xs font-bold">
                        {block.durationMin} min
                      </span>
                    )}
                  </div>
                  {block.imageUrl && (
                    <div className="overflow-hidden rounded border border-foreground/20 bg-background p-1.5 print:p-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={block.imageUrl}
                        alt={`Grafika ćwiczenia: ${block.title}`}
                        className="max-h-48 w-auto max-w-full object-contain print:max-h-36"
                      />
                    </div>
                  )}
                  <div className="grid gap-2 sm:grid-cols-3 sm:gap-4 print:grid-cols-3 print:gap-3">
                    <BlockField label="Opis" text={block.description} />
                    <BlockField label="Organizacja" text={block.organization} />
                    <BlockField label="Wskazówki" text={block.coachingPoints} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}

      {(plan.equipment || plan.notes) && (
        <footer className="print-block grid gap-4 border-t-2 border-foreground pt-4 sm:grid-cols-2 print:grid-cols-2">
          <BlockField label="Sprzęt" text={plan.equipment} />
          <BlockField label="Notatki" text={plan.notes} />
        </footer>
      )}
    </article>
  );
}
