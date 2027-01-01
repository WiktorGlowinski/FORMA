export const instant = false;

import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getActiveStaff } from "@/lib/access";
import { CoachShell } from "@/components/coach/coach-shell";
import { getAiConsent } from "@/lib/assistant/consent";
import { createClient } from "@/lib/supabase-server";
import { toAssistantAudience } from "@/lib/assistant-intro";
import { AI_CONSENT_REQUIRED } from "@/lib/ai/config";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function TrenerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const staff = await getActiveStaff();
  if (!staff) redirect("/login");

  const supabase = await createClient();
  const { data: consentProfile } = await supabase
    .from("profiles")
    .select("ai_consent_decision, ai_consent_version, ai_consent_at")
    .eq("id", staff.user.id)
    .maybeSingle();

  const pushEnabled = Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      && process.env.VAPID_PRIVATE_KEY
      && process.env.VAPID_SUBJECT,
  );

  let sessionPlansEnabled = true;
  if (staff.profile.club_id) {
    const { data: settings } = await supabase
      .from("club_training_settings")
      .select("session_plans_enabled")
      .eq("club_id", staff.profile.club_id)
      .maybeSingle();
    if (settings && typeof settings.session_plans_enabled === "boolean") {
      sessionPlansEnabled = settings.session_plans_enabled;
    }
  }

  return (
    <CoachShell
      key={staff.user.id}
      userId={staff.user.id}
      role={staff.profile.role}
      audience={toAssistantAudience(staff.profile.role)}
      initialAiConsent={getAiConsent(consentProfile)}
      aiConsentRequired={AI_CONSENT_REQUIRED}
      pushEnabled={pushEnabled}
      sessionPlansEnabled={sessionPlansEnabled}
    >
      {children}
    </CoachShell>
  );
}