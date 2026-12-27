import Link from "next/link";
import { EyeOff, Lock, ShieldCheck, type LucideIcon } from "lucide-react";
import { DATA_SAFETY } from "@/components/landing/copy";
import { CARD_CLASS, SectionIntro } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

const ICONS: LucideIcon[] = [ShieldCheck, Lock, EyeOff];

export function DataSafetySection() {
  return (
    <section id="dane" className="scroll-mt-24" aria-labelledby="dane-tytul">
      <SectionIntro id="dane-tytul" intro={DATA_SAFETY.intro} />
      <ul className="mt-8 grid gap-3 md:grid-cols-3">
        {DATA_SAFETY.items.map((text, index) => {
          const Icon = ICONS[index] ?? ShieldCheck;
          return (
            <li key={text} className={cn(CARD_CLASS, "flex gap-3 p-5")}>
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
              <p className="text-sm leading-6">{text}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 text-sm text-muted-foreground">
        {DATA_SAFETY.linksPrefix}{" "}
        <Link href="/polityka-prywatnosci" className="text-foreground underline underline-offset-4">
          polityka prywatności
        </Link>{" "}
        i{" "}
        <Link href="/rodo" className="text-foreground underline underline-offset-4">
          klauzula RODO
        </Link>
        .
      </p>
    </section>
  );
}
