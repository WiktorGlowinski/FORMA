export const instant = false;

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getActiveStaff } from "@/lib/access";
import { CoachShell } from "@/components/coach/coach-shell";
import { toAssistantAudience } from "@/lib/assistant-intro";
import { InstallHint } from "@/components/pwa/install-hint";

export default async function TrenerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const staff = await getActiveStaff();
  if (!staff) redirect("/login");

  return (
    <>
      <InstallHint />
      <CoachShell key={staff.user.id} userId={staff.user.id} audience={toAssistantAudience(staff.profile.role)}>{children}</CoachShell>
    </>
  );
}