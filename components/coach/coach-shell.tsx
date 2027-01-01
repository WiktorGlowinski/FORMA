"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, X, Users, Dumbbell, ChartNoAxesCombined, ClipboardList } from "lucide-react";
import { PitchArt, PitchMark } from "@/components/landing/mark";
import { signOutAction } from "@/app/actions/auth";
import { useCoachStore } from "@/store/useCoachStore";
import { cn } from "@/lib/utils";
import { isOutsideMenuTarget, isPanelModalTarget } from "@/components/ui/dismissible-details";
import { AssistantWidget } from "@/components/assistant/assistant-widget";
import { BugReportWidget } from "@/components/bug-reports/bug-report-widget";
import { SuggestionWidget } from "@/components/feedback/suggestion-widget";
import { NotificationSettings } from "@/components/pwa/notification-settings";
import { InstallHint } from "@/components/pwa/install-hint";
import { PanelFooter } from "@/components/layout/panel-footer";
import { getNavLinksForRole } from "@/lib/assistant/app-map";
import type { AiConsentState } from "@/lib/assistant/consent";
import type { AssistantAudience } from "@/lib/assistant-intro";
import type { StaffRole } from "@/lib/access";

const COACH_NAV_ICONS: Record<string, typeof Dumbbell> = {
  "/trener": Dumbbell,
  "/trener/konspekty": ClipboardList,
  "/trener/zawodnicy": Users,
  "/trener/analiza": ChartNoAxesCombined,
};

const COACH_NAV_LINKS = getNavLinksForRole("coach").map((entry) => ({
  href: entry.href,
  label: entry.label,
  icon: COACH_NAV_ICONS[entry.href] ?? Dumbbell,
}));

function isCoachNavActive(pathname: string, href: string) {
  if (href === "/trener") {
    return (
      pathname === "/trener" ||
      (pathname.startsWith("/trener/") &&
        !pathname.startsWith("/trener/konspekty") &&
        !pathname.startsWith("/trener/zawodnicy") &&
        !pathname.startsWith("/trener/analiza"))
    );
  }
  return pathname.startsWith(href);
}

function CoachNav({
  onNavigate,
  mobile = false,
  sessionPlansEnabled = true,
}: {
  onNavigate?: () => void;
  mobile?: boolean;
  sessionPlansEnabled?: boolean;
}) {
  const pathname = usePathname();
  const visibleLinks = sessionPlansEnabled
    ? COACH_NAV_LINKS
    : COACH_NAV_LINKS.filter((link) => link.href !== "/trener/konspekty");

  return (
    <nav
      className={cn(
        "text-sm",
        mobile ? "flex flex-col gap-1" : "hidden items-center gap-2 sm:flex sm:gap-4 [@media(max-height:500px)]:hidden",
      )}
      aria-label="Panel trenera"
    >
      {visibleLinks.map((link) => {
        const Icon = link.icon;
        const isActive = isCoachNavActive(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={onNavigate}
            className={cn(
              "flex min-h-10 items-center gap-1.5 rounded-xl border-2 font-heading uppercase transition-all active:scale-95",
              mobile ? "w-full px-3.5 py-2.5 text-sm tracking-wide" : "px-3 py-2 text-xs tracking-wider",
              isActive
                ? "border-foreground bg-primary text-primary-foreground font-bold shadow-[2px_2px_0_0_var(--foreground)]"
                : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
            )}
          >
            <Icon className="size-3.5" />
            <span>{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function CoachNavFallback() {
  return (
    <nav className="hidden items-center gap-2 sm:flex sm:gap-4 text-sm opacity-60 [@media(max-height:500px)]:hidden" aria-label="Panel trenera">
      {COACH_NAV_LINKS.map((link, index) => {
        const Icon = link.icon;
        return (
          <span
            key={link.href}
            className={cn(
              "flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 font-heading text-xs uppercase tracking-wider",
              index === 0
                ? "border-foreground bg-primary text-primary-foreground font-bold"
                : "border-transparent text-muted-foreground"
            )}
          >
            <Icon className="size-3.5" />
            <span>{link.label}</span>
          </span>
        );
      })}
    </nav>
  );
}

export function CoachShell({
  children,
  userId,
  role,
  audience,
  initialAiConsent,
  aiConsentRequired,
  pushEnabled,
  sessionPlansEnabled,
}: {
  children: React.ReactNode;
  userId: string;
  role: StaffRole;
  audience: AssistantAudience;
  initialAiConsent: AiConsentState;
  aiConsentRequired: boolean;
  pushEnabled: boolean;
  sessionPlansEnabled: boolean;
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
              <CoachNav sessionPlansEnabled={sessionPlansEnabled} />
            </Suspense>

            <MobileCoachMenu
              pushEnabled={pushEnabled}
              role={role}
              sessionPlansEnabled={sessionPlansEnabled}
            />

            <div className="h-5 w-px bg-border/80 mx-1 hidden sm:block [@media(max-height:500px)]:hidden" />

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-foreground/20 px-3 py-1.5 text-xs font-bold tracking-wider uppercase transition hover:border-destructive/60 hover:text-destructive hover:shadow-[2px_2px_0_0_var(--foreground)] active:scale-95"
            >
              <LogOut className="size-3.5" />
              <span className="hidden sm:inline [@media(max-height:500px)]:hidden">Wyloguj</span>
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
      <AssistantWidget
        key={userId}
        userId={userId}
        audience={audience}
        initialAiConsent={initialAiConsent}
        aiConsentRequired={aiConsentRequired}
      />
      <BugReportWidget />
      <SuggestionWidget />
    </div>
  );
}

function MobileCoachMenu({
  pushEnabled,
  role,
  sessionPlansEnabled,
}: {
  pushEnabled: boolean;
  role: StaffRole;
  sessionPlansEnabled: boolean;
}) {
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
    <div ref={menuRef} className="relative sm:hidden [@media(max-height:500px)]:block">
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
          className="absolute right-0 top-12 z-50 w-56 rounded-2xl border-2 border-foreground/15 bg-background p-3 shadow-[3px_3px_0_0_var(--foreground)] [@media(max-height:500px)]:max-h-[calc(100dvh-4.5rem)] [@media(max-height:500px)]:overflow-y-auto"
        >
          <Suspense fallback={<CoachNavFallback />}>
            <CoachNav
              mobile
              sessionPlansEnabled={sessionPlansEnabled}
              onNavigate={() => setIsOpen(false)}
            />
          </Suspense>
          <NotificationSettings
            enabled={pushEnabled}
            role={role}
            sessionPlansEnabled={sessionPlansEnabled}
          />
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