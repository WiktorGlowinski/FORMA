"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, LogOut, Menu } from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { PitchMark } from "@/components/landing/mark";
import { cn } from "@/lib/utils";
import { BugReportWidget } from "@/components/bug-reports/bug-report-widget";
import { SuggestionWidget } from "@/components/feedback/suggestion-widget";
import { DismissibleDetails } from "@/components/ui/dismissible-details";
import { getNavLinksForRole } from "@/lib/assistant/app-map";

const MASTER_ADMIN_NAV_LINKS = getNavLinksForRole("master_admin");

export function MasterAdminNavbar({ name }: { name: string }) {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b-2 border-foreground/15 bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/master-admin" className="flex items-center gap-2.5">
          <PitchMark className="size-7 text-primary" />
          <span className="font-heading text-2xl uppercase">Forma</span>
          <span className="hidden rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-primary sm:inline">
            Master Admin
          </span>
        </Link>
        <nav className="hidden items-center gap-2 md:flex [@media(max-height:500px)]:hidden">
          {MASTER_ADMIN_NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn("inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold uppercase", pathname === link.href ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}
            >
              <LayoutDashboard className="size-4" /> {link.label}
            </Link>
          ))}
          <span className="hidden font-mono text-xs text-muted-foreground md:inline">{name}</span>
          <form action={signOutAction}>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg border-2 border-foreground/15 px-3 py-2 text-xs font-bold uppercase hover:border-destructive hover:text-destructive">
              <LogOut className="size-3.5" /> <span className="hidden sm:inline">Wyloguj</span>
            </button>
          </form>
        </nav>
        <DismissibleDetails className="relative md:hidden [@media(max-height:500px)]:block">
          <summary
            aria-label="Otwórz menu panelu Master Admin"
            className="flex size-10 cursor-pointer list-none items-center justify-center rounded-xl border-2 border-foreground/20 bg-card"
          >
            <Menu className="size-5" />
          </summary>
          <div className="absolute right-0 top-12 z-50 w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded-2xl border-2 border-foreground/15 bg-background p-3 shadow-[3px_3px_0_0_var(--foreground)] [@media(max-height:500px)]:max-h-[calc(100dvh-4.5rem)] [@media(max-height:500px)]:overflow-y-auto">
            <nav aria-label="Nawigacja Master Admin" className="space-y-1 font-heading text-sm uppercase tracking-wide">
              {MASTER_ADMIN_NAV_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex min-h-10 items-center gap-2 rounded-xl px-3.5 py-2.5 text-foreground hover:bg-muted"
                >
                  <LayoutDashboard className="size-4" /> {link.label}
                </Link>
              ))}
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3.5 py-2.5 text-left text-destructive hover:bg-destructive/10"
                >
                  <LogOut className="size-4" /> Wyloguj
                </button>
              </form>
            </nav>
            <div className="space-y-1 border-t border-border pt-3">
              <p className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Pomoc i uwagi
              </p>
              <BugReportWidget variant="menu" desktopBreakpoint="md" />
              <SuggestionWidget variant="menu" desktopBreakpoint="md" />
            </div>
          </div>
        </DismissibleDetails>
      </div>
    </header>
  );
}
