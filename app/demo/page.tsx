import type { Metadata } from "next";
import { EvalDemo } from "@/components/landing/eval-demo";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";

export const metadata: Metadata = {
  title: "Demo szybkiej oceny składu po treningu",
  description:
    "Przetestuj demonstracyjną ocenę piłkarzy po treningu. Skład w wersji demo jest wymyślony, a oceny nie zapisują się na serwerze.",
  alternates: { canonical: "/demo" },
};

export default function DemoPage() {
  return (
    <div className="relative flex min-h-full flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-sm font-medium tracking-[0.16em] text-primary uppercase">Podgląd</p>
        <h1 className="mt-3 max-w-2xl font-heading text-4xl tracking-tight sm:text-5xl">
          Wypróbuj szybką ocenę
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          Tak trener ocenia skład po treningu: przesuwa kartę zawodnika. W prawo to powyżej swojego poziomu, w lewo słabiej,
          w górę typowo, a w dół nieobecność lub kontuzja. Skład jest wymyślony i nic nie zapisuje się na serwerze.
        </p>
        <div className="mt-10">
          <EvalDemo />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}