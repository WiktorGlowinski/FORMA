export const instant = false;

import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { PitchArt } from "@/components/landing/mark";
import { AdminNavbar } from "@/components/admin/admin-navbar";
import { AssistantWidget } from "@/components/assistant/assistant-widget";
import { BugReportWidget } from "@/components/bug-reports/bug-report-widget";
import { SuggestionWidget } from "@/components/feedback/suggestion-widget";
import { PanelFooter } from "@/components/layout/panel-footer";
import { getAiConsent } from "@/lib/assistant/consent";
import { toAssistantAudience } from "@/lib/assistant-intro";
import { InstallHint } from "@/components/pwa/install-hint";
import { AI_CONSENT_REQUIRED } from "@/lib/ai/config";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, is_active, clubs(name)")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.is_active === false) {
    redirect("/login");
  }

  if (profile.role !== "club_admin" && profile.role !== "master_admin") {
    redirect("/trener");
  }

  // Osobne zapytanie: brak kolumn zgody (przed migracją) nie może blokować logowania.
  const { data: consentProfile } = await supabase
    .from("profiles")
    .select("ai_consent_decision, ai_consent_version, ai_consent_at")
    .eq("id", user.id)
    .maybeSingle();

  const clubObj = Array.isArray(profile.clubs) ? profile.clubs[0] : profile.clubs;
  const clubName = clubObj?.name || "Klub Partnerski";

  return (
    <div className="relative flex min-h-screen flex-1 flex-col overflow-x-clip bg-background text-foreground">
      <PitchArt className="pointer-events-none fixed top-16 -right-[15%] w-[680px] text-foreground/10 select-none opacity-60 block" />
      <PitchArt className="pointer-events-none fixed bottom-0 -left-[20%] w-[600px] text-foreground/10 select-none opacity-40 hidden md:block rotate-180" />

      <AdminNavbar clubName={clubName} isMasterAdmin={profile.role === "master_admin"} />
      <InstallHint />

      <main className="relative mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>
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
  );
}