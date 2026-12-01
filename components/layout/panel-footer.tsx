import Link from "next/link";
import { FOOTER_LINKS } from "@/components/landing/copy";
import { PitchMark } from "@/components/landing/mark";
import { ContactFormButton } from "@/components/feedback/contact-form-button";

// Linki prawne i informacyjne bez „Kontaktu”: w panelu kontakt to formularz poniżej.
const PANEL_LINKS = FOOTER_LINKS.filter((item) => item.href !== "/kontakt");

/** Stopka paneli (trener, analityk, administrator): dokumenty prawne i formularz kontaktowy. */
export function PanelFooter() {
  return (
    <footer className="relative border-t-2 border-foreground/15 bg-background/95">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <PitchMark className="size-5 text-primary" />
            <span className="font-heading text-2xl leading-none uppercase">Forma</span>
          </div>
          <p className="mt-2 max-w-md text-xs leading-5 text-muted-foreground">
            Masz pytanie albo problem z kontem? Napisz do nas przez formularz. Pomysły na nowe funkcje wyślesz przyciskiem „Propozycja” z boku ekranu.
          </p>
        </div>
        <div className="flex flex-col gap-3 md:items-end">
          <nav aria-label="Dokumenty i informacje" className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground">
            {PANEL_LINKS.map((item) => (
              <Link key={item.href} href={item.href} className="pitch-link">
                {item.label}
              </Link>
            ))}
          </nav>
          <ContactFormButton />
        </div>
      </div>
    </footer>
  );
}
