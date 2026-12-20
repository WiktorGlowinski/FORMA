export const instant = false;

import { connection } from "next/server";
import { getTrainingSettingsAction } from "@/app/actions/session-plans";
import { getActiveStaff } from "@/lib/access";
import { TrainingSettingsForm } from "./training-settings-form";

export const metadata = {
  title: "Szkolenie | FORMA",
};

export default async function AdminTrainingSettingsPage() {
  await connection();

  const [staff, result] = await Promise.all([getActiveStaff(), getTrainingSettingsAction()]);

  if (!result.success) {
    return (
      <div className="rounded-2xl border-2 border-destructive bg-destructive/10 p-6 text-xs font-mono text-destructive">
        {result.error || "Nie udało się załadować ustawień szkolenia."}
      </div>
    );
  }

  // Zapis ustawień jest tylko dla administratora klubu (tak samo w akcji i w RLS).
  return (
    <TrainingSettingsForm
      initialSettings={result.data}
      canEdit={staff?.profile.role === "club_admin"}
    />
  );
}
