export const instant = false;

import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getActiveStaff } from "@/lib/access";
import { CoachShell } from "@/components/coach/coach-shell";
import { toAssistantAudience } from "@/lib/assistant-intro";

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

  const pushEnabled = Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      && process.env.VAPID_PRIVATE_KEY
      && process.env.VAPID_SUBJECT,
  );

  return (
    <CoachShell
      key={staff.user.id}
      userId={staff.user.id}
      audience={toAssistantAudience(staff.profile.role)}
      pushEnabled={pushEnabled}
    >
      {children}
    </CoachShell>
  );
}