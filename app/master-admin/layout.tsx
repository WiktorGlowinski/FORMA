export const instant = false;

import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { MasterAdminNavbar } from "@/components/master-admin/master-admin-navbar";
import { BugReportWidget } from "@/components/bug-reports/bug-report-widget";
import { SuggestionWidget } from "@/components/feedback/suggestion-widget";
import { AssistantWidget } from "@/components/assistant/assistant-widget";
import { getAiConsent } from "@/lib/assistant/consent";
import { InstallHint } from "@/components/pwa/install-hint";
import { AI_CONSENT_REQUIRED } from "@/lib/ai/config";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function MasterAdminLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.is_active === false) redirect("/login");
  if (profile.role !== "master_admin") redirect("/admin");

  // Osobne zapytanie: brak kolumn zgody (przed migracją) nie może blokować logowania.
  const { data: consentProfile } = await supabase
    .from("profiles")
    .select("ai_consent_decision, ai_consent_version, ai_consent_at")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <MasterAdminNavbar name={profile.full_name || "Master Admin"} />
      <InstallHint />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      <AssistantWidget
        key={user.id}
        userId={user.id}
        audience="master_admin"
        initialAiConsent={getAiConsent(consentProfile)}
        aiConsentRequired={AI_CONSENT_REQUIRED}
      />
      <BugReportWidget desktopBreakpoint="md" />
      <SuggestionWidget desktopBreakpoint="md" />
    </div>
  );
}