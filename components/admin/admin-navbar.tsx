"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PitchMark } from "@/components/landing/mark";
import { signOutAction } from "@/app/actions/auth";
import { 
  Menu, 
  X, 
  LogOut, 
  LayoutDashboard, 
  Layers, 
  Award, 
  Users, 
  Calendar,
  MapPin,
  ClipboardList,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BugReportWidget } from "@/components/bug-reports/bug-report-widget";
import { SuggestionWidget } from "@/components/feedback/suggestion-widget";
import { isPanelModalTarget } from "@/components/ui/dismissible-details";
import { getNavLinksForRole } from "@/lib/assistant/app-map";

interface AdminNavbarProps {
  clubName: string;
  isMasterAdmin?: boolean;
}

const ADMIN_NAV_ICONS: Record<string, typeof LayoutDashboard> = {
  "/admin": LayoutDashboard,
  "/admin/druzyny": Layers,
  "/admin/sztab": Award,
  "/admin/zawodnicy": Users,
  "/admin/sezony": Calendar,
  "/admin/boiska": MapPin,
  "/admin/szkolenie": ClipboardList,
};

const NAV_LINKS = getNavLinksForRole("club_admin").map((entry) => ({
  href: entry.href,
  label: entry.label,
  icon: ADMIN_NAV_ICONS[entry.href] ?? LayoutDashboard,
}));

export function AdminNavbar({ clubName, isMasterAdmin = false }: AdminNavbarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function closeOutside(event: PointerEvent) {
      const target = event.target;
      if (
        target instanceof Node &&
        !menuRef.current?.contains(target) &&
        !triggerRef.current?.contains(target) &&
        !isPanelModalTarget(target)
      ) {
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
    <header className="sticky top-0 z-40 border-b-2 border-foreground/15 bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* LOGO I NAZWA KLUBU */}
        <div className="flex items-center gap-3">
          <Link 
            href="/admin" 
            onClick={() => setIsOpen(false)}
            className="group flex items-center gap-2.5 text-foreground"
          >
            <PitchMark className="size-7 text-primary transition-transform duration-200 group-hover:rotate-12" />
            <span className="font-heading text-[1.85rem] leading-none tracking-wide uppercase">
              Forma
            </span>
          </Link>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
            {clubName}
          </span>
        </div>

        {/* NAWIGACJA DESKTOP (od ekranów md w górę) */}
        <nav 
          className="hidden md:flex items-center gap-1 lg:gap-6 text-xs font-heading uppercase tracking-wider [@media(max-height:500px)]:hidden"
          aria-label="Nawigacja administratora"
        >
          {NAV_LINKS.map((link) => {
            const isActive =
              link.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "px-2 py-1 transition-colors rounded-md",
                  isActive
                    ? "font-bold text-primary bg-primary/10"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {link.label}
              </Link>
            );
          })}

          <span className="h-4 w-px bg-foreground/20" />

          {isMasterAdmin && (
            <Link
              href="/master-admin"
              className="rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary transition-colors hover:bg-primary/20"
            >
              Master Admin
            </Link>
          )}

          {/* Wylogowanie Desktop */}
          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md border-2 border-foreground/15 px-3 py-1.5 text-xs font-semibold tracking-wider uppercase transition hover:-translate-y-0.5 hover:border-destructive/60 hover:text-destructive hover:shadow-[2px_2px_0_0_var(--foreground)] active:scale-95"
            >
              <LogOut className="size-3.5" />
              <span className="hidden lg:inline">Wyloguj</span>
            </button>
          </form>
        </nav>

        {/* PRZYCISK HAMBURGERA NA TELEFON */}
        <div className="flex items-center md:hidden [@media(max-height:500px)]:flex">
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label="Przełącz menu"
            aria-expanded={isOpen}
            className="inline-flex size-10 items-center justify-center rounded-xl border-2 border-foreground/20 bg-card text-foreground transition active:scale-95 shadow-[2px_2px_0_0_var(--foreground)]"
          >
            {isOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {/* ROZWIJANY PANEL MOBILNY */}
      {isOpen && (
        <div ref={menuRef} className="md:hidden border-t-2 border-foreground/15 bg-card/98 px-4 py-4 space-y-3 backdrop-blur-xl animate-in slide-in-from-top-2 duration-150 shadow-lg [@media(max-height:500px)]:block [@media(max-height:500px)]:max-h-[calc(100dvh-4rem)] [@media(max-height:500px)]:overflow-y-auto">
          <div className="flex items-center justify-between pb-2 border-b border-border/80">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
              Menu Zarządzania
            </span>
            <span className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground font-semibold">
              {clubName}
            </span>
          </div>

          <div className="space-y-1">
            {NAV_LINKS.map((link) => {
              const Icon = link.icon;
              const isActive =
                link.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setIsOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3.5 py-2.5 font-heading text-sm uppercase tracking-wide transition active:scale-[0.99]",
                    isActive
                      ? "bg-primary text-primary-foreground font-bold shadow-[2px_2px_0_0_var(--foreground)]"
                      : "text-foreground hover:bg-muted"
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="space-y-1 border-t border-border/80 pt-3">
            <p className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Pomoc i uwagi
            </p>
            <BugReportWidget variant="menu" desktopBreakpoint="md" />
            <SuggestionWidget variant="menu" desktopBreakpoint="md" />
          </div>

          <div className="border-t border-border/80 pt-2">
            {isMasterAdmin && (
              <Link
                href="/master-admin"
                onClick={() => setIsOpen(false)}
                className="mb-2 flex items-center justify-center rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 font-heading text-xs font-bold uppercase tracking-wider text-primary"
              >
                Panel Master Admin
              </Link>
            )}
            <form action={signOutAction}>
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-destructive/30 bg-destructive/10 px-4 py-2.5 font-heading text-xs uppercase tracking-wider font-bold text-destructive hover:bg-destructive/20 transition active:scale-95"
              >
                <LogOut className="size-4" />
                <span>Wyloguj z systemu</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}