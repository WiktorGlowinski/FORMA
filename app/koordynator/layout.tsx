import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { LogOut, Menu } from 'lucide-react'
import { signOutAction } from '@/app/actions/auth'
import { createClient } from '@/lib/supabase-server'
import { PitchArt, PitchMark } from '@/components/landing/mark'
import { BugReportWidget } from '@/components/bug-reports/bug-report-widget'
import { SuggestionWidget } from '@/components/feedback/suggestion-widget'
import { PanelFooter } from '@/components/layout/panel-footer'
import { AssistantWidget } from '@/components/assistant/assistant-widget'
import { getNavLinksForRole } from '@/lib/assistant/app-map'
import { getAiConsent } from '@/lib/assistant/consent'
import { toAssistantAudience } from '@/lib/assistant-intro'
import { DismissibleDetails } from '@/components/ui/dismissible-details'
import { InstallHint } from '@/components/pwa/install-hint'
import { NotificationSettings } from '@/components/pwa/notification-settings'
import { isStaffRole } from '@/lib/access'
import { AI_CONSENT_REQUIRED } from '@/lib/ai/config'

export const instant = false

export const metadata: Metadata = {
    robots: { index: false, follow: false },
}

export default async function CoordinatorLayout({
    children,
}: {
    children: React.ReactNode
}) {
    await connection()
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
        redirect('/login')
    }

    const { data: profile } = await supabase
        .from('profiles')
        .select('role, is_active, club_id')
        .eq('id', user.id)
        .maybeSingle()

    if (!profile || profile.is_active === false || !isStaffRole(profile.role)) {
        redirect('/login')
    }

    if (!['coordinator', 'club_admin', 'master_admin'].includes(profile.role)) {
        redirect('/trener')
    }

    // Osobne zapytanie: brak kolumn zgody (przed migracją) nie może blokować logowania.
    const { data: consentProfile } = await supabase
        .from('profiles')
        .select('ai_consent_decision, ai_consent_version, ai_consent_at')
        .eq('id', user.id)
        .maybeSingle()

    const coordinatorNavLinks = getNavLinksForRole('coordinator')

    let sessionPlansEnabled = true
    if (profile.club_id) {
        const { data: settings } = await supabase
            .from('club_training_settings')
            .select('session_plans_enabled')
            .eq('club_id', profile.club_id)
            .maybeSingle()
        if (settings && typeof settings.session_plans_enabled === 'boolean') {
            sessionPlansEnabled = settings.session_plans_enabled
        }
    }

    let leadsTrainings = false
    if (profile.role === 'coordinator' && profile.club_id) {
        const { data: ledTraining } = await supabase
            .from('trainings')
            .select('id')
            .eq('club_id', profile.club_id)
            .eq('lead_coach_id', user.id)
            .limit(1)
            .maybeSingle()
        leadsTrainings = Boolean(ledTraining)
    }

    const pushEnabled = Boolean(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
        && process.env.VAPID_PRIVATE_KEY
        && process.env.VAPID_SUBJECT,
    )

    return (
        <div className="relative flex min-h-screen flex-1 flex-col overflow-x-clip bg-background text-foreground">
            <PitchArt className="pointer-events-none fixed top-16 -right-[15%] block w-[680px] select-none text-foreground/10 opacity-60" />
            <PitchArt className="pointer-events-none fixed bottom-0 -left-[20%] hidden w-[600px] rotate-180 select-none text-foreground/10 opacity-40 md:block" />

            <header className="sticky top-0 z-40 border-b-2 border-foreground/15 bg-background/95 backdrop-blur-md">
                <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
                    <div className="flex items-center gap-3">
                        <Link href="/koordynator" className="group flex items-center gap-2.5 text-foreground">
                            <PitchMark className="size-7 text-primary transition-transform duration-200 group-hover:rotate-12" />
                            <span className="font-heading text-[1.85rem] leading-none tracking-wide uppercase">Forma</span>
                        </Link>
                        <span className="hidden items-center rounded-md border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-primary sm:inline-flex">
                            Koordynator
                        </span>
                    </div>
                    <nav aria-label="Nawigacja koordynatora" className="hidden items-center gap-1 text-xs font-heading uppercase tracking-wider md:flex sm:gap-2 [@media(max-height:500px)]:hidden">
                        {coordinatorNavLinks.map((link) => (
                            <Link key={link.href} href={link.href} className="rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary">{link.label}</Link>
                        ))}
                        <Link href="/koordynator/biblioteka" className="rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary">Biblioteka</Link>
                        {profile.role !== 'coordinator' && (
                            <Link href="/admin" className="rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary">Panel administratora</Link>
                        )}
                        <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
                        <form action={signOutAction}>
                            <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl border-2 border-foreground/20 px-3 py-1.5 font-heading text-xs font-bold uppercase tracking-wider transition hover:border-destructive/60 hover:text-destructive hover:shadow-[2px_2px_0_0_var(--foreground)] active:scale-95">
                                <LogOut className="size-3.5" />
                                <span>Wyloguj</span>
                            </button>
                        </form>
                    </nav>
                    <DismissibleDetails className="relative md:hidden [@media(max-height:500px)]:block">
                        <summary aria-label="Otwórz menu panelu koordynatora" className="flex size-10 cursor-pointer list-none items-center justify-center rounded-xl border-2 border-foreground/20 bg-card">
                            <Menu className="size-5" />
                        </summary>
                        <div className="absolute right-0 top-12 z-50 w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded-2xl border-2 border-foreground/15 bg-background p-3 shadow-[3px_3px_0_0_var(--foreground)] [@media(max-height:500px)]:max-h-[calc(100dvh-4.5rem)] [@media(max-height:500px)]:overflow-y-auto">
                            <nav aria-label="Nawigacja koordynatora" className="flex flex-col gap-1 text-sm font-heading uppercase tracking-wide">
                                {coordinatorNavLinks.map((link) => (
                                    <Link key={link.href} href={link.href} className="flex min-h-10 items-center rounded-xl px-3.5 py-2.5 text-foreground transition-colors hover:bg-muted">{link.label}</Link>
                                ))}
                                <Link href="/koordynator/biblioteka" className="flex min-h-10 items-center rounded-xl px-3.5 py-2.5 text-foreground transition-colors hover:bg-muted">Biblioteka</Link>
                                {profile.role !== 'coordinator' && (
                                    <Link href="/admin" className="flex min-h-10 items-center rounded-xl px-3.5 py-2.5 text-foreground transition-colors hover:bg-muted">Panel administratora</Link>
                                )}
                                <form action={signOutAction}>
                                    <button type="submit" className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3.5 py-2.5 text-left font-heading text-sm uppercase tracking-wide text-destructive hover:bg-destructive/10">
                                        <LogOut className="size-4" />
                                        <span>Wyloguj</span>
                                    </button>
                                </form>
                            </nav>
                            <NotificationSettings
                                enabled={pushEnabled}
                                role={profile.role}
                                sessionPlansEnabled={sessionPlansEnabled}
                                leadsTrainings={leadsTrainings}
                            />
                            <div className="space-y-1 border-t border-border pt-3">
                                <p className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Pomoc i uwagi</p>
                                <BugReportWidget variant="menu" desktopBreakpoint="md" />
                                <SuggestionWidget variant="menu" desktopBreakpoint="md" />
                            </div>
                        </div>
                    </DismissibleDetails>
                </div>
            </header>
            <InstallHint />
            <main className="relative mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
            <PanelFooter />
            <AssistantWidget
                key={user.id}
                userId={user.id}
                audience={toAssistantAudience(profile.role)}
                initialAiConsent={getAiConsent(consentProfile)}
                aiConsentRequired={AI_CONSENT_REQUIRED}
            />
            <BugReportWidget desktopBreakpoint="md" />
            <SuggestionWidget desktopBreakpoint="md" />
        </div>
    )
}