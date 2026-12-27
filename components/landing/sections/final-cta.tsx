import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { FINAL_CTA } from "@/components/landing/copy";
import { cn } from "@/lib/utils";

/** Końcowe wezwanie na ciemnym tle: bg-foreground / text-background w obu motywach daje kontrast powyżej 4.5:1. */
export function FinalCtaSection() {
  return (
    <section aria-labelledby="cta-tytul" className="rounded-md border-2 border-foreground bg-foreground px-5 py-10 text-background sm:px-10 sm:py-14">
      <h2 id="cta-tytul" className="font-heading text-4xl tracking-tight text-balance sm:text-5xl">
        {FINAL_CTA.title}
      </h2>
      <p className="mt-4 max-w-2xl text-base leading-7 text-background/85">{FINAL_CTA.text}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link
          href={FINAL_CTA.primary.href}
          className={cn(
            buttonVariants({ size: "lg" }),
            "min-h-11 border-2 border-background px-5 text-base transition-transform hover:-translate-y-0.5 hover:shadow-[4px_4px_0_0_var(--background)] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
          )}
        >
          {FINAL_CTA.primary.label}
          <ArrowRight aria-hidden="true" />
        </Link>
        <Link
          href={FINAL_CTA.secondary.href}
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "min-h-11 border-2 border-background/60 bg-transparent px-5 text-base text-background transition-transform hover:-translate-y-0.5 hover:border-background hover:bg-background hover:text-foreground hover:shadow-[4px_4px_0_0_var(--background)] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
          )}
        >
          {FINAL_CTA.secondary.label}
        </Link>
      </div>
    </section>
  );
}
