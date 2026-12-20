import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSessionPlanPrintDataAction } from "@/app/actions/session-plan-print";
import { PrintForma } from "@/components/session-plans/print-forma";
import { PrintPzpn } from "@/components/session-plans/print-pzpn";
import { PrintToolbar } from "@/components/session-plans/print-toolbar";
import {
  parsePrintLayout,
  printDocumentTitle,
  type PrintLayout,
} from "@/components/session-plans/print-utils";
import { BackLink } from "@/components/ui/back-link";
import { getActiveStaff } from "@/lib/access";

type SearchParams = Record<string, string | string[] | undefined>;

async function SessionPlanPrintContent({
  paramsPromise,
  searchParamsPromise,
}: {
  paramsPromise: Promise<{ trainingId: string }>;
  searchParamsPromise: Promise<SearchParams>;
}) {
  await connection();
  const staff = await getActiveStaff();
  if (!staff) redirect("/login");

  const [{ trainingId }, searchParams] = await Promise.all([paramsPromise, searchParamsPromise]);
  const result = await getSessionPlanPrintDataAction(trainingId);

  if (!result.success) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <BackLink href={`/trener/${trainingId}`}>Wróć do jednostki</BackLink>
        <section className="print-card rounded-md border-2 border-destructive/40 bg-card p-5">
          <h1 className="font-heading text-2xl uppercase text-destructive">Nie można wydrukować konspektu</h1>
          <p className="mt-2 font-mono text-sm text-muted-foreground">{result.error}</p>
        </section>
      </div>
    );
  }

  const data = result.data;
  // Profil „Standard” drukuje tylko układ FORMA; PZPN ma oba, domyślnie PZPN (SPEC §4).
  const layouts: PrintLayout[] = data.programProfile === "pzpn" ? ["pzpn", "forma"] : ["forma"];
  const requested = parsePrintLayout(searchParams.uklad);
  const layout = requested && layouts.includes(requested) ? requested : layouts[0];

  return (
    <>
      <PrintToolbar
        trainingId={trainingId}
        layout={layout}
        layouts={layouts}
        documentTitle={printDocumentTitle(data)}
        autoPrint={searchParams.drukuj === "1"}
      />
      {layout === "pzpn" ? <PrintPzpn data={data} /> : <PrintForma data={data} />}
    </>
  );
}

export default function SessionPlanPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ trainingId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <p className="p-6 font-mono text-xs text-muted-foreground animate-pulse">
          Przygotowanie konspektu do druku…
        </p>
      }
    >
      <SessionPlanPrintContent paramsPromise={params} searchParamsPromise={searchParams} />
    </Suspense>
  );
}
