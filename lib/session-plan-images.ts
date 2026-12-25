import "server-only";

import { createClient } from "@/lib/supabase-server";

export const SESSION_PLAN_IMAGES_BUCKET = "session-plan-images";
const SIGNED_URL_EXPIRES_IN = 3600;
const UUID_SEGMENT = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export function isValidImagePathForClub(path: string, clubId: string): boolean {
  if (typeof path !== "string" || path.length === 0 || path.length > 300) return false;
  const escapedClubId = clubId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escapedClubId}/${UUID_SEGMENT}\\.(webp|jpg|png)$`, "i");
  return pattern.test(path);
}

/**
 * Zwraca mapę path -> podpisany URL (ważny 1 h) wyłącznie dla ścieżek
 * należących do klubu zalogowanego użytkownika (klient z RLS, bez supabaseAdmin).
 */
export async function getSignedImageUrls(
  paths: readonly (string | null | undefined)[]
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const rawPaths = [...new Set(paths.filter((p): p is string => typeof p === "string" && p.length > 0))];
  if (rawPaths.length === 0) return result;

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return result;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("club_id")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile?.club_id) return result;

  const validPaths = rawPaths.filter((path) => isValidImagePathForClub(path, profile.club_id));
  if (validPaths.length === 0) return result;

  const { data, error } = await supabase.storage
    .from(SESSION_PLAN_IMAGES_BUCKET)
    .createSignedUrls(validPaths, SIGNED_URL_EXPIRES_IN);
  if (error || !data) return result;

  for (const item of data) {
    if (item.path && item.signedUrl && !item.error) {
      result.set(item.path, item.signedUrl);
    }
  }
  return result;
}
