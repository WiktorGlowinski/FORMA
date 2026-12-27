import { CARD_CLASS } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

export function ScaleSection() {
  return (
    <section id="skala" className="scroll-mt-24" aria-labelledby="skala-tytul">
      <div className="max-w-2xl">
        <p className="text-sm font-medium tracking-[0.16em] text-primary uppercase">Skala</p>
        <h2 id="skala-tytul" className="mt-2 font-heading text-4xl tracking-tight sm:text-5xl">
          Cztery statusy. Jeden wybór.
        </h2>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          Dla jednego zawodnika i jednego treningu trener wskazuje dokładnie jedną rzecz. Brak oceny
          nie zamienia się w zero. Odwołany trening nie prosi o skład.
        </p>
      </div>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <ScaleCard
          symbol="−"
          tone="text-minus"
          title="Słabiej niż zwykle"
          text="Funkcjonował poniżej swojego aktualnego poziomu. To nie znaczy, że jest słabym zawodnikiem."
        />
        <ScaleCard
          symbol="0"
          tone="text-zero"
          title="Typowy poziom"
          text="Trening w jego normie. Zero na skali nie jest brakiem danych ani karą."
        />
        <ScaleCard
          symbol="+"
          tone="text-plus"
          title="Powyżej siebie"
          text="Lepiej niż własna norma. Plus U12 nie robi z nikogo lepszego zawodnika niż kolega z zerem."
        />
        <ScaleCard
          symbol="nb"
          tone="text-foreground"
          title="Nieobecny"
          text="Nieusprawiedliwiona, usprawiedliwiona, choroba albo kontuzja. Osobno od ocen i od siebie nawzajem."
        />
      </div>
    </section>
  );
}

function ScaleCard({
  symbol,
  tone,
  title,
  text,
}: {
  symbol: string;
  tone: string;
  title: string;
  text: string;
}) {
  return (
    <article className={cn(CARD_CLASS, "p-5")}>
      <p className={cn("font-heading text-5xl leading-none", tone)}>{symbol}</p>
      <h3 className="mt-4 text-lg font-medium">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
    </article>
  );
}
