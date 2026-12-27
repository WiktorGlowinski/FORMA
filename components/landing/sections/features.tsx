import {
  ChartLine,
  ClipboardCheck,
  NotebookPen,
  SmilePlus,
  Smartphone,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { FEATURES, type FeatureIcon } from "@/components/landing/copy";
import { CARD_CLASS, CARD_HOVER_CLASS, SectionIntro } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

const ICONS: Record<FeatureIcon, LucideIcon> = {
  "notebook-pen": NotebookPen,
  "clipboard-check": ClipboardCheck,
  "smile-plus": SmilePlus,
  "chart-line": ChartLine,
  sparkles: Sparkles,
  smartphone: Smartphone,
};

export function FeaturesSection() {
  return (
    <section id="funkcje" className="scroll-mt-24" aria-labelledby="funkcje-tytul">
      <SectionIntro id="funkcje-tytul" intro={FEATURES.intro} />
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.items.map((feature) => {
          const Icon = ICONS[feature.icon];
          return (
            <li key={feature.title} className={cn(CARD_CLASS, CARD_HOVER_CLASS, "p-5")}>
              <span className="grid size-10 place-items-center rounded-md border-2 border-foreground/15 text-primary">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-heading text-2xl tracking-tight">{feature.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.text}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
