import { ROLES } from "@/components/landing/copy";
import { CARD_CLASS, SectionIntro } from "@/components/landing/sections/shared";
import { cn } from "@/lib/utils";

export function RolesSection() {
  return (
    <section id="role" className="scroll-mt-24" aria-labelledby="role-tytul">
      <SectionIntro id="role-tytul" intro={ROLES.intro} />
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {ROLES.items.map((role) => (
          <article key={role.title} className={cn(CARD_CLASS, "p-6")}>
            <h3 className="font-heading text-3xl tracking-tight">{role.title}</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{role.text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
