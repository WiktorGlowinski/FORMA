import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { admin, signedIn } from "../helpers/db";
import { hasAccount, MISSING_ACCOUNT_MESSAGE } from "../helpers/accounts";

test.skip(!hasAccount("admin"), MISSING_ACCOUNT_MESSAGE);

test("funkcje RPC pulpitu odmawiają dostępu użytkownikowi bez roli master_admin", async () => {
  const client = await signedIn("admin");
  const results = await Promise.all([
    client.rpc("get_system_health"),
    client.rpc("get_usage_by_club", { p_days: 7 }),
    client.rpc("get_data_stats"),
    client.rpc("get_notification_stats", { p_days: 7 }),
    client.rpc("purge_old_audit_logs", { p_months: 120 }),
  ]);

  for (const result of results) {
    expect(result.error).not.toBeNull();
  }
});

test("get_usage_by_club zwraca wyłącznie istniejące kluby", async () => {
  test.skip(!hasAccount("master_admin"), MISSING_ACCOUNT_MESSAGE);
  const client = await signedIn("master_admin");
  const [{ data: usage, error: usageError }, { data: clubs, error: clubsError }] = await Promise.all([
    client.rpc("get_usage_by_club", { p_days: 7 }),
    admin().from("clubs").select("id"),
  ]);
  if (usageError) throw usageError;
  if (clubsError) throw clubsError;

  const existingClubIds = new Set((clubs ?? []).map((club) => club.id));
  for (const row of usage ?? []) {
    expect(existingClubIds.has(row.club_id)).toBe(true);
  }
});

test("app_events jest widoczne tylko dla master_admin", async () => {
  test.skip(!hasAccount("master_admin"), MISSING_ACCOUNT_MESSAGE);
  const source = `e2e-rls-${randomUUID()}`;
  const { data: inserted, error: insertError } = await admin()
    .from("app_events")
    .insert({ kind: "ai_call", source })
    .select("id")
    .single();
  if (insertError) throw insertError;

  try {
    const [regularUser, masterAdmin] = await Promise.all([
      signedIn("admin"),
      signedIn("master_admin"),
    ]);
    const [{ data: regularRows, error: regularError }, { data: masterRows, error: masterError }] =
      await Promise.all([
        regularUser.from("app_events").select("id").eq("id", inserted.id),
        masterAdmin.from("app_events").select("id").eq("id", inserted.id),
      ]);
    if (regularError) throw regularError;
    if (masterError) throw masterError;
    expect(regularRows).toHaveLength(0);
    expect(masterRows).toHaveLength(1);
  } finally {
    const { error } = await admin().from("app_events").delete().eq("id", inserted.id);
    if (error) throw error;
  }
});
