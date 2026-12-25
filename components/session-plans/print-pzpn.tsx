import type { SessionPlanPrintData } from "@/app/actions/session-plan-print";
import {
  blocksByPart,
  formatPrintDate,
  formatPrintTime,
  totalMinutes,
} from "@/components/session-plans/print-utils";

/*
 * Układ PZPN według wzoru klienta: neutralny czarno-biały dokument tabelaryczny
 * bez logo i kolorów FORMY. Cały wzór znajduje się w tym jednym pliku (SPEC §6).
 */

const cell = "border border-foreground px-2 py-1.5 align-top print:px-1.5 print:py-1";
const labelCell = `${cell} text-left font-bold`;
const shadedLabelCell = `${cell} bg-muted text-left font-bold`;

const PART_LABELS_VERTICAL: Record<string, string> = {
  wstepna: "CZĘŚĆ WSTĘPNA",
  glowna: "CZĘŚĆ GŁÓWNA",
  koncowa: "CZĘŚĆ KOŃCOWA",
};

export function PrintPzpn({ data }: { data: SessionPlanPrintData }) {
  const { training, plan } = data;
  const parts = blocksByPart(plan.blocks);
  const category = training.ageGroup || training.teamName;
  const equipmentItems = plan.equipmentItems ?? [];
  const totalMin = totalMinutes(plan.blocks);
  const durationLabel = formatPrintTime(data) || (totalMin > 0 ? `${totalMin} min` : "—");

  return (
    <article
      data-print-layout="pzpn"
      className="mx-auto w-full max-w-[210mm] space-y-4 border border-foreground/20 bg-card p-4 font-sans text-[12px] leading-snug text-foreground sm:p-6 print:max-w-none print:space-y-2.5 print:border-0 print:p-0 print:text-[9pt]"
    >
      <h1 className="text-center text-base font-bold uppercase tracking-wide print:text-[11.5pt]">
        {category ? `KONSPEKT TRENINGOWY – ${category}` : "KONSPEKT TRENINGOWY"}
      </h1>

      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[560px] border-collapse print:min-w-0">
          <tbody>
            <tr>
              <th scope="row" className={`${labelCell} w-[16%]`}>Trener</th>
              <td className={`${cell} w-[34%]`}>{data.coachName || "—"}</td>
              <th scope="row" className={`${labelCell} w-[16%]`}>Asystent</th>
              <td className={`${cell} w-[34%]`}>{data.assistantCoachName || "—"}</td>
            </tr>
            <tr>
              <th scope="row" className={shadedLabelCell}>Temat zajęć</th>
              <td className={cell} colSpan={3}>{training.topic || plan.goal || "—"}</td>
            </tr>
            <tr>
              <th scope="row" className={labelCell}>Cel gry</th>
              <td className={`${cell} whitespace-pre-line`}>{plan.gameObjective || "—"}</td>
              <th scope="row" className={labelCell}>Zasady gry</th>
              <td className={`${cell} whitespace-pre-line`}>{plan.gamePrinciples || "—"}</td>
            </tr>
            <tr>
              <th scope="row" className={labelCell}>Działania</th>
              <td className={`${cell} whitespace-pre-line`}>{plan.actions || "—"}</td>
              <th scope="row" className={shadedLabelCell}>Kategoria</th>
              <td className={cell}>{category || "—"}</td>
            </tr>
            <tr>
              <td className={cell} colSpan={4}>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4 print:grid-cols-4">
                  <span>
                    <strong>Data:</strong> {formatPrintDate(training.date)}
                  </span>
                  <span>
                    <strong>Czas zajęć:</strong> {durationLabel}
                  </span>
                  <span>
                    <strong>Nr zajęć:</strong> {plan.sessionNumber ?? "—"}
                  </span>
                  <span>
                    <strong>Liczba zawodników:</strong> {plan.playerCount ?? "—"}
                  </span>
                </div>
              </td>
            </tr>
            {equipmentItems.length > 0 && (
              <tr>
                <th scope="row" className={labelCell}>Liczba</th>
                {equipmentItems.map((item) => (
                  <td key={item.name} className={`${cell} text-center`}>
                    {item.qty ?? "✓"}
                  </td>
                ))}
              </tr>
            )}
            {equipmentItems.length > 0 && plan.equipment && (
              <tr>
                <th scope="row" className={labelCell}>Inne</th>
                <td className={cell} colSpan={equipmentItems.length}>
                  {plan.equipment}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[560px] border-collapse print:min-w-0">
          <tbody>
            <tr>
              <th scope="row" className={`${labelCell} w-[16%]`}>Przybory</th>
              {equipmentItems.length > 0 ? (
                equipmentItems.map((item) => (
                  <td key={item.name} className={`${cell} text-center font-medium`}>
                    {item.name}
                  </td>
                ))
              ) : (
                <td className={cell}>{plan.equipment || "—"}</td>
              )}
            </tr>
            {equipmentItems.length > 0 && (
              <tr>
                <th scope="row" className={labelCell}>Liczba</th>
                {equipmentItems.map((item) => (
                  <td key={item.name} className={`${cell} text-center`}>
                    {item.qty ?? "✓"}
                  </td>
                ))}
              </tr>
            )}
            {equipmentItems.length > 0 && plan.equipment && (
              <tr>
                <th scope="row" className={labelCell}>Inne</th>
                <td className={cell} colSpan={equipmentItems.length}>
                  {plan.equipment}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {parts.map(({ part, label, blocks }) => (
        <section key={part} className="print:break-inside-avoid-page">
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[560px] border-collapse print:min-w-0">
              <thead>
                <tr>
                  <th scope="col" className={`${cell} w-8`} aria-label="Część treningu" />
                  <th scope="col" className={`${labelCell} w-[45%]`}>Grafika</th>
                  <th scope="col" className={`${labelCell} w-[40%]`}>Opis / Ograniczenia</th>
                  <th scope="col" className={`${labelCell} w-[10%] text-center`}>Czas</th>
                </tr>
              </thead>
              <tbody>
                {blocks.length === 0 ? (
                  <tr>
                    <th
                      scope="rowgroup"
                      className={`${cell} w-8 text-center align-middle font-bold uppercase tracking-wider`}
                    >
                      <span
                        className="inline-block whitespace-nowrap text-[10px] leading-none"
                        style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                      >
                        {PART_LABELS_VERTICAL[part] ?? label.toUpperCase()}
                      </span>
                    </th>
                    <td colSpan={3} className={`${cell} text-muted-foreground`}>
                      Brak ćwiczeń w tej części.
                    </td>
                  </tr>
                ) : (
                  blocks.map((block, index) => (
                    <tr key={block.id} className="print:break-inside-avoid">
                      {index === 0 && (
                        <th
                          scope="rowgroup"
                          rowSpan={blocks.length}
                          className={`${cell} w-8 text-center align-middle font-bold uppercase tracking-wider`}
                        >
                          <span
                            className="inline-block whitespace-nowrap text-[10px] leading-none"
                            style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                          >
                            {PART_LABELS_VERTICAL[part] ?? label.toUpperCase()}
                          </span>
                        </th>
                      )}
                      <td className={`${cell} text-center align-middle`}>
                        {block.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={block.imageUrl}
                            alt={`Grafika ćwiczenia: ${block.title}`}
                            className="mx-auto max-h-44 w-auto max-w-full object-contain print:max-h-36"
                          />
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className={cell}>
                        <p className="font-bold">{block.title}</p>
                        {block.description && (
                          <p className="mt-1 whitespace-pre-line">
                            <strong>Przebieg, ograniczenia:</strong> {block.description}
                          </p>
                        )}
                        {block.coachingPoints && (
                          <p className="mt-1 whitespace-pre-line">
                            <strong>Wskazówki i korekta:</strong> {block.coachingPoints}
                          </p>
                        )}
                        {block.organization && (
                          <p className="mt-1 whitespace-pre-line">
                            <strong>Pole gry:</strong> {block.organization}
                          </p>
                        )}
                      </td>
                      <td className={`${cell} whitespace-nowrap text-center`}>
                        {block.durationMin !== null ? `${block.durationMin} min` : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </article>
  );
}
