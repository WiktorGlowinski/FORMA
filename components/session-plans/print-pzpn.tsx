import type { ReactNode } from "react";
import type { SessionPlanPrintData } from "@/app/actions/session-plan-print";
import {
  blocksByPart,
  formatPrintDate,
  formatPrintTime,
  totalMinutes,
} from "@/components/session-plans/print-utils";

/*
 * Układ PZPN: neutralny dokument tabelaryczny, bez logo i kolorów FORMY.
 * Cały wzór jest w tym jednym pliku, żeby po otrzymaniu wzoru od klienta
 * zmiana dotyczyła tylko tego komponentu (SPEC, sekcja 6).
 */

const cell = "border border-foreground px-2 py-1.5 align-top print:px-1.5 print:py-1";

/** Para „etykieta – wartość” w tabeli nagłówka; `wide` zajmuje całą szerokość. */
function HeaderPair({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <>
      <th scope="row" className={`${cell} w-[18%] bg-muted text-left font-semibold`}>
        {label}
      </th>
      <td className={cell} colSpan={wide ? 3 : undefined}>
        {children || "—"}
      </td>
    </>
  );
}

function MultilineText({ text }: { text: string | null }) {
  if (!text) return null;
  return <p className="mt-1 whitespace-pre-line text-muted-foreground">{text}</p>;
}

export function PrintPzpn({ data }: { data: SessionPlanPrintData }) {
  const { training, plan } = data;
  const parts = blocksByPart(plan.blocks);
  const team = training.ageGroup ? `${training.teamName} (${training.ageGroup})` : training.teamName;

  return (
    <article
      data-print-layout="pzpn"
      className="mx-auto w-full max-w-[210mm] space-y-5 border-2 border-foreground/20 bg-card p-4 font-sans text-[13px] leading-snug text-foreground sm:p-8 print:max-w-none print:space-y-3 print:border-0 print:p-0 print:text-[9.5pt]"
    >
      <h1 className="text-center text-lg font-bold uppercase tracking-wide print:text-[12pt]">
        Konspekt zajęć treningowych
      </h1>

      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[560px] border-collapse print:min-w-0">
          <tbody>
            <tr>
              <HeaderPair label="Klub">{data.club.name}</HeaderPair>
              <HeaderPair label="Trener">{data.coachName}</HeaderPair>
            </tr>
            <tr>
              <HeaderPair label="Drużyna i kategoria">{team}</HeaderPair>
              <HeaderPair label="Miejsce">{data.place}</HeaderPair>
            </tr>
            <tr>
              <HeaderPair label="Data">{formatPrintDate(training.date)}</HeaderPair>
              <HeaderPair label="Godzina">{formatPrintTime(data)}</HeaderPair>
            </tr>
            <tr>
              <HeaderPair label="Temat" wide>{training.topic}</HeaderPair>
            </tr>
            <tr>
              <HeaderPair label="Cel" wide>{plan.goal}</HeaderPair>
            </tr>
          </tbody>
        </table>
      </div>

      {parts.map(({ part, label, blocks }) => (
        <section key={part} className="space-y-1.5 print:space-y-1">
          <h2 className="text-sm font-bold uppercase tracking-wide">{label}</h2>
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[560px] border-collapse print:min-w-0">
              <thead>
                <tr className="bg-muted">
                  <th scope="col" className={`${cell} w-[22%] text-left`}>Grafika</th>
                  <th scope="col" className={`${cell} w-[30%] text-left`}>Ćwiczenie i opis</th>
                  <th scope="col" className={`${cell} w-[20%] text-left`}>Organizacja</th>
                  <th scope="col" className={`${cell} w-[9%] text-left`}>Czas</th>
                  <th scope="col" className={`${cell} text-left`}>Wskazówki</th>
                </tr>
              </thead>
              <tbody>
                {blocks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className={`${cell} text-muted-foreground`}>
                      Brak ćwiczeń w tej części.
                    </td>
                  </tr>
                ) : (
                  blocks.map((block) => (
                    <tr key={block.id} className="print:break-inside-avoid">
                      <td className={cell}>
                        {block.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={block.imageUrl}
                            alt={`Grafika ćwiczenia: ${block.title}`}
                            className="max-h-28 w-auto max-w-full object-contain print:max-h-24"
                          />
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className={cell}>
                        <p className="font-semibold">{block.title}</p>
                        <MultilineText text={block.description} />
                      </td>
                      <td className={`${cell} whitespace-pre-line`}>{block.organization ?? "—"}</td>
                      <td className={`${cell} whitespace-nowrap`}>
                        {block.durationMin !== null ? `${block.durationMin} min` : "—"}
                      </td>
                      <td className={`${cell} whitespace-pre-line`}>{block.coachingPoints ?? "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <footer className="print-block space-y-3">
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[560px] border-collapse print:min-w-0">
            <tbody>
              <tr>
                <HeaderPair label="Sprzęt">{plan.equipment}</HeaderPair>
                <HeaderPair label="Łączny czas">
                  <span className="whitespace-nowrap">{totalMinutes(plan.blocks)} min</span>
                </HeaderPair>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="flex justify-end pt-8 print:pt-6">
          <div className="w-64 border-t border-foreground pt-1 text-center text-xs">Podpis trenera</div>
        </div>
      </footer>
    </article>
  );
}
