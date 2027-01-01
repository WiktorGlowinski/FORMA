import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function SkeletonPageHeader({
  lines = true,
}: {
  lines?: boolean;
}) {
  return (
    <header className="space-y-2 border-b-2 border-foreground/15 pb-5">
      <Skeleton className="h-3 w-28 rounded-sm" />
      <Skeleton className="h-10 w-2/3 max-w-md rounded-md sm:h-12" />
      {lines && <Skeleton className="h-4 w-4/5 max-w-xl rounded-sm" />}
    </header>
  );
}

export function SkeletonCard({
  className = "",
  lines = 3,
}: {
  className?: string;
  lines?: 2 | 3;
}) {
  return (
    <div className={cn("min-w-0 rounded-2xl border-2 border-foreground/10 bg-card p-5", className)}>
      <Skeleton className="h-5 w-2/3 rounded-sm" />
      <div className="mt-4 space-y-2">
        {Array.from({ length: lines }, (_, index) => (
          <Skeleton
            key={index}
            className={`h-3 rounded-sm ${index === lines - 1 ? "w-3/5" : "w-full"}`}
          />
        ))}
      </div>
    </div>
  );
}

export function SkeletonListRow() {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border-2 border-foreground/10 bg-card p-3 sm:p-4">
      <Skeleton className="size-11 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-2/3 rounded-sm" />
        <Skeleton className="h-3 w-1/2 rounded-sm" />
      </div>
      <Skeleton className="h-10 w-16 shrink-0 rounded-lg" />
    </div>
  );
}

export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <>
      <div className="space-y-3 md:hidden">
        {Array.from({ length: rows }, (_, index) => (
          <SkeletonCard key={index} lines={2} className="p-4" />
        ))}
      </div>
      <div className="hidden overflow-hidden rounded-2xl border-2 border-foreground/10 bg-card md:block">
        <div className="grid grid-cols-[1.4fr_1fr_0.8fr_0.7fr] gap-4 border-b-2 border-foreground/10 p-4">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-3 w-4/5 rounded-sm" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="grid grid-cols-[1.4fr_1fr_0.8fr_0.7fr] gap-4 border-b border-foreground/10 p-4 last:border-b-0"
          >
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-4 w-full max-w-36 rounded-sm" />
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

export function SkeletonStatTiles({ count = 4 }: { count?: 3 | 4 }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="rounded-2xl border-2 border-foreground/10 bg-card p-5"
        >
          <Skeleton className="h-3 w-2/3 rounded-sm" />
          <Skeleton className="mt-4 h-9 w-1/2 rounded-md" />
          <Skeleton className="mt-2 h-3 w-4/5 rounded-sm" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonChart({ className = "" }: { className?: string }) {
  const heights = ["35%", "62%", "48%", "82%", "55%", "72%", "43%", "68%"];
  return (
    <div className={cn("rounded-2xl border-2 border-foreground/10 bg-card p-5", className)}>
      <Skeleton className="h-5 w-1/3 rounded-sm" />
      <div className="mt-6 flex h-48 min-w-0 gap-3 border-b border-l border-foreground/15 pl-3">
        <div className="flex min-w-0 flex-1 items-end justify-around gap-2">
          {heights.map((height, index) => (
            <Skeleton
              key={index}
              className="min-w-2 flex-1 rounded-t-sm rounded-b-none"
              style={{ height }}
            />
          ))}
        </div>
      </div>
      <div className="mt-3 flex justify-between">
        {[0, 1, 2, 3, 4].map((item) => (
          <Skeleton key={item} className="h-2 w-8 rounded-sm" />
        ))}
      </div>
    </div>
  );
}

export function SkeletonForm({ fields = 4 }: { fields?: number }) {
  return (
    <div className="space-y-5">
      {Array.from({ length: fields }, (_, index) => (
        <label key={index} className="block space-y-2">
          <Skeleton className="h-3 w-1/3 rounded-sm" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </label>
      ))}
      <Skeleton className="h-11 w-36 rounded-lg" />
    </div>
  );
}

export function SkeletonTabs({ count = 3 }: { count?: number }) {
  return (
    <div className="flex min-w-0 gap-2 overflow-hidden border-b-2 border-foreground/10">
      {Array.from({ length: count }, (_, index) => (
        <Skeleton key={index} className="h-10 w-28 shrink-0 rounded-t-lg rounded-b-none" />
      ))}
    </div>
  );
}

export function SkeletonDrillEditor() {
  return (
    <LoadingRegion label="Ładowanie edytora schematów…">
      <div className="fixed inset-0 z-[80] flex items-center justify-center bg-background/90 p-4">
        <div className="w-full max-w-3xl space-y-3 rounded-2xl border-2 border-foreground/15 bg-card p-4">
          <div className="flex items-center gap-2">
            {[0, 1, 2, 3, 4].map((item) => (
              <Skeleton key={item} className="size-10 rounded-lg" />
            ))}
            <Skeleton className="ml-auto h-10 w-24 rounded-lg" />
          </div>
          <div className="relative aspect-[16/10] overflow-hidden rounded-xl border-2 border-foreground/15 bg-primary/5">
            <Skeleton className="absolute inset-x-5 top-1/2 h-px -translate-y-1/2 rounded-none" />
            <Skeleton className="absolute inset-y-5 left-1/2 w-px -translate-x-1/2 rounded-none" />
            <Skeleton className="absolute top-1/2 left-1/2 size-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent ring-2 ring-foreground/10" />
          </div>
        </div>
      </div>
    </LoadingRegion>
  );
}

export function SkeletonToggleList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 rounded-xl border-2 border-foreground/10 bg-card p-4"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2 rounded-sm" />
            <Skeleton className="h-3 w-4/5 rounded-sm" />
          </div>
          <Skeleton className="h-7 w-12 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function CoachTrainingsSkeleton() {
  return (
    <LoadingRegion label="Ładowanie treningów…">
      <div className="space-y-6">
        <SkeletonPageHeader />
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28 rounded-lg" />
          <Skeleton className="h-10 w-28 rounded-lg" />
        </div>
        <div className="space-y-3">
          {[0, 1, 2, 3].map((item) => <SkeletonListRow key={item} />)}
        </div>
      </div>
    </LoadingRegion>
  );
}

export function CoachSessionPlansSkeleton() {
  return (
    <LoadingRegion label="Ładowanie konspektów…">
      <div className="mx-auto max-w-5xl space-y-6">
        <SkeletonPageHeader />
        <div className="grid gap-3 rounded-2xl border-2 border-foreground/10 bg-card p-4 sm:grid-cols-3">
          {[0, 1, 2].map((item) => <Skeleton key={item} className="h-10 rounded-lg" />)}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((item) => <SkeletonCard key={item} lines={2} />)}
        </div>
      </div>
    </LoadingRegion>
  );
}

export function CoachEvaluationSkeleton() {
  return (
    <LoadingRegion label="Ładowanie oceny treningu…">
      <div className="mx-auto max-w-xl space-y-5">
        <SkeletonPageHeader />
        <SkeletonCard lines={2} className="p-6" />
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-12 rounded-xl" />)}
        </div>
        <div className="space-y-2 rounded-xl border-2 border-foreground/10 bg-card p-4">
          <div className="flex justify-between"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-12" /></div>
          <Skeleton className="h-3 w-full rounded-full" />
        </div>
      </div>
    </LoadingRegion>
  );
}

export function CoachSessionPlanSkeleton() {
  return (
    <LoadingRegion label="Ładowanie konspektu…">
      <div className="mx-auto max-w-3xl space-y-6">
        <SkeletonPageHeader />
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2].map((item) => <Skeleton key={item} className="h-11 rounded-lg" />)}
        </div>
        {["Część wstępna", "Część główna", "Część końcowa"].map((part, index) => (
          <section key={part} className="space-y-3 rounded-2xl border-2 border-foreground/10 bg-card p-4">
            <Skeleton className="h-5 w-40 rounded-sm" />
            {[0, ...(index === 1 ? [1] : [])].map((item) => (
              <div key={item} className="space-y-2 rounded-xl border-2 border-foreground/10 p-3">
                <Skeleton className="h-3 w-1/3 rounded-sm" />
                <Skeleton className="h-11 w-full rounded-md" />
              </div>
            ))}
          </section>
        ))}
      </div>
    </LoadingRegion>
  );
}

export function CoachPrintSkeleton() {
  return (
    <LoadingRegion label="Przygotowanie konspektu do druku…">
      <div className="mx-auto max-w-[210mm] space-y-4">
        <Skeleton className="h-11 w-40 rounded-lg" />
        <div className="mx-auto aspect-[210/297] w-full max-w-[210mm] space-y-5 border-2 border-foreground/15 bg-card p-8 shadow-[2px_2px_0_0_var(--foreground)] sm:p-12">
          <Skeleton className="h-7 w-2/3 rounded-sm" />
          <Skeleton className="h-4 w-1/2 rounded-sm" />
          {[0, 1, 2].map((item) => (
            <div key={item} className="space-y-3 border-t-2 border-foreground/10 pt-5">
              <Skeleton className="h-5 w-1/3 rounded-sm" />
              <Skeleton className="h-3 w-full rounded-sm" />
              <Skeleton className="h-3 w-5/6 rounded-sm" />
              <Skeleton className="h-3 w-2/3 rounded-sm" />
            </div>
          ))}
        </div>
      </div>
    </LoadingRegion>
  );
}

export function CoachRosterSkeleton() {
  return (
    <LoadingRegion label="Ładowanie kadry zawodniczej…">
      <div className="space-y-6">
        <SkeletonPageHeader />
        <div className="flex gap-2"><Skeleton className="h-10 w-40 rounded-lg" /><Skeleton className="h-10 w-28 rounded-lg" /></div>
        <div className="space-y-3">{[0, 1, 2, 3, 4].map((item) => <SkeletonListRow key={item} />)}</div>
      </div>
    </LoadingRegion>
  );
}

export function CoachPlayerSkeleton() {
  return (
    <LoadingRegion label="Ładowanie karty zawodnika…">
      <div className="space-y-6">
        <SkeletonPageHeader />
        <SkeletonChart />
        <div className="space-y-3">{[0, 1, 2].map((item) => <SkeletonListRow key={item} />)}</div>
      </div>
    </LoadingRegion>
  );
}

export function CoachAnalyticsSkeleton() {
  return (
    <LoadingRegion label="Ładowanie analizy zespołu…">
      <div className="space-y-6">
        <SkeletonPageHeader />
        <SkeletonStatTiles count={4} />
        <SkeletonChart />
      </div>
    </LoadingRegion>
  );
}

export function CoachComparisonSkeleton() {
  return (
    <LoadingRegion label="Ładowanie porównania ocen…">
      <div className="mx-auto max-w-4xl space-y-6">
        <SkeletonPageHeader />
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonCard /><SkeletonCard />
        </div>
        <SkeletonChart />
      </div>
    </LoadingRegion>
  );
}

export function CoachSecondReviewSkeleton() {
  return (
    <LoadingRegion label="Ładowanie oceny drugiego trenera…">
      <div className="mx-auto max-w-xl space-y-5 pb-20">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-10 w-24 rounded-lg" />
          <Skeleton className="h-7 w-40 rounded-md" />
        </div>
        <section className="space-y-2 rounded-2xl border-2 border-foreground/10 bg-card p-4">
          <Skeleton className="h-3 w-2/3 rounded-sm" />
          <Skeleton className="h-6 w-4/5 rounded-sm" />
          <Skeleton className="h-3 w-1/2 rounded-sm" />
        </section>
        <SkeletonCard lines={2} className="min-h-64 p-6" />
        <div className="grid grid-cols-3 gap-2.5">
          {[0, 1, 2].map((item) => <Skeleton key={item} className="h-14 rounded-xl" />)}
        </div>
        <div className="space-y-3 rounded-2xl border-2 border-foreground/10 bg-card p-4">
          <Skeleton className="h-3 w-1/3 rounded-sm" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
        <div className="flex items-center justify-between">
          <Skeleton className="h-10 w-28 rounded-lg" />
          <Skeleton className="h-10 w-28 rounded-lg" />
        </div>
      </div>
    </LoadingRegion>
  );
}

export function AdminOverviewSkeleton() {
  return (
    <LoadingRegion label="Ładowanie przeglądu administratora…">
      <div className="space-y-8">
        <SkeletonPageHeader />
        <SkeletonStatTiles count={4} />
        <div className="grid gap-4 md:grid-cols-2"><SkeletonCard /><SkeletonCard /></div>
      </div>
    </LoadingRegion>
  );
}

export function AdminListSkeleton({ title }: { title: string }) {
  return (
    <LoadingRegion label={`Ładowanie: ${title}…`}>
      <div className="space-y-6">
        <SkeletonPageHeader />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-48 rounded-lg" />
          <Skeleton className="h-10 w-28 rounded-lg" />
        </div>
        <SkeletonTable rows={5} />
      </div>
    </LoadingRegion>
  );
}

export function AdminTrainingSettingsSkeleton() {
  return (
    <LoadingRegion label="Ładowanie ustawień szkolenia…">
      <div className="mx-auto max-w-3xl space-y-6">
        <SkeletonPageHeader />
        <div className="rounded-2xl border-2 border-foreground/10 bg-card p-5">
          <SkeletonForm fields={5} />
        </div>
      </div>
    </LoadingRegion>
  );
}

export function CoordinatorOverviewSkeleton() {
  return (
    <LoadingRegion label="Ładowanie przeglądu koordynatora…">
      <div className="space-y-6">
        <SkeletonPageHeader />
        <div className="grid gap-3 rounded-2xl border-2 border-foreground/10 bg-card p-4 sm:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => <Skeleton key={item} className="h-10 rounded-lg" />)}
        </div>
        <SkeletonStatTiles count={4} />
        <SkeletonTable rows={5} />
      </div>
    </LoadingRegion>
  );
}

export function CoordinatorLibrarySkeleton() {
  return (
    <LoadingRegion label="Ładowanie biblioteki ćwiczeń…">
      <div className="space-y-6">
        <SkeletonPageHeader />
        <SkeletonTabs />
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((item) => <Skeleton key={item} className="h-10 rounded-lg" />)}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => <SkeletonCard key={item} />)}
        </div>
      </div>
    </LoadingRegion>
  );
}

export function CoordinatorTrainingSkeleton() {
  return (
    <LoadingRegion label="Ładowanie treningu…">
      <div className="space-y-6">
        <Skeleton className="h-10 w-40 rounded-lg" />
        <SkeletonPageHeader />
        <SkeletonStatTiles count={4} />
        <SkeletonStatTiles count={4} />
        <SkeletonCard lines={2} />
        <SkeletonTable rows={5} />
      </div>
    </LoadingRegion>
  );
}

export function CoordinatorComparisonSkeleton() {
  return (
    <LoadingRegion label="Ładowanie porównania ocen…">
      <div className="mx-auto max-w-4xl space-y-6">
        <Skeleton className="h-10 w-40 rounded-lg" />
        <SkeletonChart />
        <div className="grid gap-4 md:grid-cols-2"><SkeletonCard /><SkeletonCard /></div>
      </div>
    </LoadingRegion>
  );
}

export function CoordinatorEvaluationSkeleton() {
  return (
    <LoadingRegion label="Ładowanie oceny zawodnika…">
      <div className="space-y-6">
        <SkeletonPageHeader />
        <SkeletonStatTiles count={3} />
        <SkeletonCard />
        <SkeletonChart />
      </div>
    </LoadingRegion>
  );
}

export function CoordinatorPlayerSkeleton() {
  return (
    <LoadingRegion label="Ładowanie zawodnika…">
      <div className="space-y-6">
        <SkeletonPageHeader />
        <SkeletonStatTiles count={3} />
        <SkeletonChart />
        <SkeletonTable rows={4} />
      </div>
    </LoadingRegion>
  );
}

export function MasterAdminSkeleton() {
  return (
    <LoadingRegion label="Ładowanie przeglądu master-admin…">
      <div className="space-y-6">
        <SkeletonPageHeader />
        <SkeletonStatTiles count={4} />
        <SkeletonTable rows={5} />
      </div>
    </LoadingRegion>
  );
}

export function SurveySkeleton() {
  return (
    <LoadingRegion label="Ładowanie ankiety…">
      <main className="min-h-screen bg-background p-4 sm:p-6">
        <div className="mx-auto max-w-md space-y-5 rounded-2xl border-2 border-foreground/15 bg-card p-5 sm:p-8">
          <SkeletonPageHeader />
          {[0, 1, 2, 3].map((question) => (
            <section key={question} className="space-y-3 border-b border-foreground/10 pb-5">
              <Skeleton className="h-5 w-4/5 rounded-sm" />
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {[0, 1, 2, 3, 4].map((answer) => <Skeleton key={answer} className="h-11 rounded-xl" />)}
              </div>
            </section>
          ))}
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      </main>
    </LoadingRegion>
  );
}

export function LoginFormSkeleton() {
  return (
    <LoadingRegion label="Ładowanie formularza logowania…">
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
        <div className="w-full max-w-[440px] space-y-6">
          <div className="space-y-3 text-center">
            <Skeleton className="mx-auto h-12 w-40 rounded-md" />
            <Skeleton className="mx-auto h-8 w-56 rounded-md" />
            <Skeleton className="mx-auto h-4 w-64 rounded-sm" />
          </div>
          <div className="space-y-5 rounded-2xl border-2 border-foreground/15 bg-card p-6">
            <SkeletonForm fields={2} />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="mx-auto h-4 w-40 rounded-sm" />
          </div>
        </div>
      </div>
    </LoadingRegion>
  );
}
