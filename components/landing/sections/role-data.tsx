import { ClipboardCheck, MessagesSquare, Users } from "lucide-react";
import { CARD_CLASS } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

const SAMPLE_BARS = [
  { label: "−", count: 3, tone: "bg-minus" },
  { label: "0", count: 3, tone: "bg-zero" },
  { label: "+", count: 1, tone: "bg-plus" },
];

const SAMPLE_TIMELINE = ["0", "+", "0", "−", "−", "0", "nb", "−"] as const;

export function RoleDataSection() {
  return (
    <section id="rola-danych" className="scroll-mt-24 grid gap-8 lg:grid-cols-2 lg:items-center">
      <div>
        <p className="text-sm font-medium tracking-[0.16em] text-primary uppercase">Co zostaje w klubie</p>
        <h2 className="mt-2 font-heading text-4xl tracking-tight sm:text-5xl">
          Profil, nie klasyfikacja.
        </h2>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          Przy zawodniku widać zespół, historię jednostek, rozkład minus / zero / plus, frekwencję
          i powody absencji. Jeśli wróci ankieta, obok siada zmęczenie i zadowolenie z treningu.
          Seria minusów albo wysokie zmęczenie to sygnał, żeby sprawdzić — nie diagnoza.
        </p>
        <ul className="mt-6 space-y-3 text-sm">
          <li className="flex gap-3">
            <ClipboardCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            Każdy procent ma obok liczbę treningów, z których wyszedł.
          </li>
          <li className="flex gap-3">
            <Users className="mt-0.5 size-4 shrink-0 text-primary" />
            Zmiana zespołu nie kasuje wcześniejszych ocen. Zostają przy treningu, na którym powstały.
          </li>
          <li className="flex gap-3">
            <MessagesSquare className="mt-0.5 size-4 shrink-0 text-primary" />
            Ankieta jest decyzją trenera. Bez niej trening i tak można zamknąć.
          </li>
        </ul>
      </div>

      <article className={cn(CARD_CLASS, "p-5 sm:p-6")} aria-label="Przykładowy profil zawodnika">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.14em] text-muted-foreground uppercase">Przykład · ostatnie 8 jednostek</p>
            <h3 className="mt-1 font-heading text-3xl tracking-tight">Lena Wójcik</h3>
            <p className="text-sm text-muted-foreground">U14 · skrzydłowa · wymyślony profil</p>
          </div>
          <p className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
            dane wymyślone
          </p>
        </div>

        <div className="mt-6">
          <div className="flex h-3 overflow-hidden rounded-full">
            {SAMPLE_BARS.map((bar) => (
              <div key={bar.label} className={bar.tone} style={{ flex: bar.count }} />
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            3× minus · 3× zero · 1× plus, z 7 obecności. Jedna nieobecność (choroba) nie weszła do słupka.
          </p>
        </div>

        <p className="mt-5 text-xs tracking-[0.14em] text-muted-foreground uppercase">
          Od najstarszej jednostki
        </p>
        <ol className="mt-2 flex gap-1.5" aria-label="Ostatnie osiem jednostek, od najstarszej">
          {SAMPLE_TIMELINE.map((mark, index) => (
            <li
              key={`${mark}-${index}`}
              className={cn(
                "grid h-10 flex-1 place-items-center rounded-sm text-xs font-semibold transition duration-150 hover:-translate-y-1 hover:shadow-[2px_2px_0_0_var(--foreground)]",
                mark === "−" && "bg-minus/20 text-minus",
                mark === "0" && "bg-zero/20 text-zero",
                mark === "+" && "bg-plus/20 text-plus",
                mark === "nb" && "bg-muted text-muted-foreground",
              )}
            >
              <span className="sr-only">Jednostka {index + 1}: </span>
              {mark === "nb" ? "nb" : mark}
            </li>
          ))}
        </ol>

        <div className="mt-5 rounded-2xl bg-muted/80 p-4">
          <p className="text-xs tracking-[0.14em] text-muted-foreground uppercase">Sygnał do sprawdzenia</p>
          <p className="mt-1 text-sm leading-6">
            Dwa minusy z rzędu i zmęczenie 4/5 po ostatniej jednostce. Warto porozmawiać po treningu.
            System nie mówi, dlaczego tak jest.
          </p>
        </div>
      </article>
    </section>
  );
}
