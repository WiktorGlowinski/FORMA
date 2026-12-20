"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, X, Users, Dumbbell, ChartNoAxesCombined } from "lucide-react";
import { PitchArt, PitchMark } from "@/components/landing/mark";
import { signOutAction } from "@/app/actions/auth";
import { useCoachStore } from "@/store/useCoachStore";
import { cn } from "@/lib/utils";
import { isOutsideMenuTarget, isPanelModalTarget } from "@/components/ui/dismissible-details";
import { AssistantWidget } from "@/components/assistant/assistant-widget";
import { BugReportWidget } from "@/components/bug-reports/bug-report-widget";
import { SuggestionWidget } from "@/components/feedback/suggestion-widget";
import { PushToggle } from "@/components/pwa/push-toggle";
import { InstallHint } from "@/components/pwa/install-hint";
import { PanelFooter } from "@/components/layout/panel-footer";
import type { AssistantAudience } from "@/lib/assistant-intro";

function CoachNav({ onNavigate, mobile = false }: { onNavigate?: () => void; mobile?: boolean }) {
  const pathname = usePathname();
  const isUnitsActive =
    pathname === "/trener" ||
    (pathname.startsWith("/trener/") &&
      !pathname.startsWith("/trener/zawodnicy") &&
      !pathname.startsWith("/trener/analiza"));
  const isSquadActive = pathname.startsWith("/trener/zawodnicy");
  const isAnalyticsActive = pathname.startsWith("/trener/analiza");

  return (
    <nav
      className={cn(
        "text-sm",
        mobile ? "flex flex-col gap-1" : "hidden items-center gap-2 sm:flex sm:gap-4",
      )}
      aria-label="Panel trenera"
    >
      <Link
        href="/trener"
        onClick={onNavigate}
        className={cn(
          "flex min-h-10 items-center gap-1.5 rounded-xl border-2 font-heading uppercase transition-all active:scale-95",
          mobile ? "w-full px-3.5 py-2.5 text-sm tracking-wide" : "px-3 py-2 text-xs tracking-wider",
          isUnitsActive
            ? "border-foreground bg-primary text-primary-foreground font-bold shadow-[2px_2px_0_0_var(--foreground)]"
            : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
        )}
      >
        <Dumbbell className="size-3.5" />
        <span>Jednostki</span>
      </Link>

      <Link
        href="/trener/zawodnicy"
        onClick={onNavigate}
        className={cn(
          "flex min-h-10 items-center gap-1.5 rounded-xl border-2 font-heading uppercase transition-all active:scale-95",
          mobile ? "w-full px-3.5 py-2.5 text-sm tracking-wide" : "px-3 py-2 text-xs tracking-wider",
          isSquadActive
            ? "border-foreground bg-primary text-primary-foreground font-bold shadow-[2px_2px_0_0_var(--foreground)]"
            : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
        )}
      >
        <Users className="size-3.5" />
        <span>Kadra</span>
      </Link>

      <Link
        href="/trener/analiza"
        onClick={onNavigate}
        className={cn(
          "flex min-h-10 items-center gap-1.5 rounded-xl border-2 font-heading uppercase transition-all active:scale-95",
          mobile ? "w-full px-3.5 py-2.5 text-sm tracking-wide" : "px-3 py-2 text-xs tracking-wider",
          isAnalyticsActive
            ? "border-foreground bg-primary text-primary-foreground font-bold shadow-[2px_2px_0_0_var(--foreground)]"
            : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
        )}
      >
        <ChartNoAxesCombined className="size-3.5" />
        <span>Analiza</span>
      </Link>
    </nav>
  );
}

function CoachNavFallback() {
  return (
    <nav className="flex items-center gap-2 sm:gap-4 text-sm opacity-60" aria-label="Panel trenera">
      <span className="flex items-center gap-1.5 rounded-xl border-2 border-foreground bg-primary text-primary-foreground font-bold px-3 py-1.5 font-heading text-xs uppercase tracking-wider">
        <Dumbbell className="size-3.5" />
        <span>Jednostki</span>
      </span>
      <span className="flex items-center gap-1.5 rounded-xl border-2 border-transparent text-muted-foreground px-3 py-1.5 font-heading text-xs uppercase tracking-wider">
        <Users className="size-3.5" />
        <span>Kadra</span>
      </span>
      <span className="flex items-center gap-1.5 rounded-xl border-2 border-transparent text-muted-foreground px-3 py-1.5 font-heading text-xs uppercase tracking-wider">
        <ChartNoAxesCombined className="size-3.5" />
        <span>Analiza</span>
      </span>
    </nav>
  );
}

export function CoachShell({
  children,
  userId,
  audience,
  pushEnabled,
}: {
  children: React.ReactNode;
  userId: string;
  audience: AssistantAudience;
  pushEnabled: boolean;
}) {
  const invalidateCache = useCoachStore((state) => state.invalidateCache);

  async function handleSignOut() {
    invalidateCache();
    await signOutAction();
  }

  return (
    <div className="relative flex min-h-screen flex-1 flex-col overflow-x-hidden bg-background">
      {/* LINIE BOISKA FORMY W TLE */}
      <PitchArt className="pointer-events-none fixed top-16 -right-[15%] w-[680px] text-foreground/10 select-none opacity-60 block" />
      <PitchArt className="pointer-events-none fixed bottom-0 -left-[20%] w-[600px] text-foreground/10 select-none opacity-40 hidden md:block rotate-180" />

      {/* GÓRNY PASEK NAWIGACYJNY */}
      <header className="fixed inset-x-0 top-0 z-50 border-b-2 border-foreground/15 bg-background/95 backdrop-blur-md shadow-[0_2px_0_0_rgba(0,0,0,0.02)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/trener" className="group flex items-center gap-2.5 text-foreground">
            <PitchMark className="size-7 text-primary transition-transform duration-200 group-hover:rotate-12" />
            <span className="font-heading text-[1.85rem] leading-none tracking-wide uppercase">Forma</span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-4">
            <Suspense fallback={<CoachNavFallback />}>
              <CoachNav />
            </Suspense>

            <MobileCoachMenu pushEnabled={pushEnabled} />

            <div className="h-5 w-px bg-border/80 mx-1 hidden sm:block" />

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-foreground/20 px-3 py-1.5 text-xs font-bold tracking-wider uppercase transition hover:border-destructive/60 hover:text-destructive hover:shadow-[2px_2px_0_0_var(--foreground)] active:scale-95"
            >
              <LogOut className="size-3.5" />
              <span className="hidden sm:inline">Wyloguj</span>
            </button>
          </div>
        </div>
      </header>

      {/* GŁÓWNA TREŚĆ */}
      <main className="relative mx-auto w-full max-w-6xl flex-1 px-4 pb-6 pt-20 sm:px-6 sm:pb-8 sm:pt-24">
        <InstallHint insidePanelMain />
        {children}
      </main>
      <PanelFooter />
      <AssistantWidget key={userId} userId={userId} audience={audience} />
      <BugReportWidget />
      <SuggestionWidget />
    </div>
  );
}

function MobileCoachMenu({ pushEnabled }: { pushEnabled: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function closeOutside(event: PointerEvent) {
      if (isOutsideMenuTarget(menuRef.current, event.target)) {
        setIsOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || isPanelModalTarget(event.target)) return;
      setIsOpen(false);
      triggerRef.current?.focus();
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  return (
    <div ref={menuRef} className="relative sm:hidden">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-controls="coach-mobile-menu"
        className="inline-flex size-9 items-center justify-center rounded-xl border-2 border-foreground/20 transition hover:border-foreground active:scale-95"
      >
        <span className="sr-only">{isOpen ? "Zamknij menu" : "Otwórz menu"}</span>
        {isOpen ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>

      {isOpen && (
        <div
          id="coach-mobile-menu"
          className="absolute right-0 top-12 z-50 w-56 rounded-2xl border-2 border-foreground/15 bg-background p-3 shadow-[3px_3px_0_0_var(--foreground)]"
        >
          <Suspense fallback={<CoachNavFallback />}>
            <CoachNav mobile onNavigate={() => setIsOpen(false)} />
          </Suspense>
          <PushToggle enabled={pushEnabled} />
          <div className="mt-3 space-y-1 border-t border-border pt-3">
            <p className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Pomoc i uwagi
            </p>
            <BugReportWidget variant="menu" />
            <SuggestionWidget variant="menu" />
          </div>
        </div>
      )}
    </div>
  );
}