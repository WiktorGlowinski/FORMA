import "server-only";

import type { User } from "@supabase/supabase-js";
import { siteUrl } from "@/lib/site-url";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { StaffRole } from "@/lib/access";

/**
 * Wspólny mechanizm zaproszeń (sztab klubu i pierwszy administrator klubu).
 * Uprawnienia sprawdza wywołująca Server Action, zanim użyje tych funkcji.
 */

/** Musi odpowiadać ustawieniu „Email OTP Expiration” w Supabase (lokalnie: otp_expiry w config.toml). */
export const INVITE_VALIDITY_LABEL = "1 godzinę";

export const ACCOUNT_EXISTS_MESSAGE = "Konto z tym adresem e-mail już istnieje.";

type InviteLinkType = "invite" | "recovery";

type InvitedAccountResult =
  | { success: true; userId: string; inviteUrl: string }
  | { success: false; reason: "exists" | "auth" | "link" | "profile"; message: string };

const RESET_PATH = "/reset-hasla";

function buildInviteUrl(
  properties: { hashed_token?: string; action_link?: string } | null | undefined,
  type: InviteLinkType,
): string | null {
  if (properties?.hashed_token) {
    return `${siteUrl.origin}${RESET_PATH}?token_hash=${encodeURIComponent(properties.hashed_token)}&type=${type}`;
  }
  return properties?.action_link || null;
}

/** Zaproszenie czeka, dopóki osoba nie ustawi własnego hasła (samo otwarcie linku nie wystarcza). */
export function isInvitePending(user: Pick<User, "user_metadata">): boolean {
  return user.user_metadata?.must_change_password === true;
}

export async function createInvitedAccount(params: {
  email: string;
  fullName: string;
  role: Exclude<StaffRole, "master_admin">;
  clubId: string;
  phone?: string | null;
  avatarUrl?: string | null;
}): Promise<InvitedAccountResult> {
  const { email, fullName, role, clubId } = params;
  const phone = params.phone ?? null;
  const avatarUrl = params.avatarUrl ?? null;

  // generateLink dla konta z oczekującym zaproszeniem nie zwraca błędu, tylko istniejącego
  // użytkownika, dlatego duplikat trzeba wykryć przed jego wywołaniem.
  const { data: existing, error: existingError } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (existingError) return { success: false, reason: "auth", message: existingError.message };
  if (existing) return { success: false, reason: "exists", message: ACCOUNT_EXISTS_MESSAGE };

  const { data: linkData, error: authError } = await supabaseAdmin.auth.admin.generateLink({
    type: "invite",
    email,
    options: {
      redirectTo: `${siteUrl.origin}${RESET_PATH}`,
      data: { full_name: fullName, avatar_url: avatarUrl, must_change_password: true },
    },
  });
  if (authError || !linkData?.user) {
    if (authError?.code === "email_exists" || authError?.code === "user_already_exists") {
      return { success: false, reason: "exists", message: ACCOUNT_EXISTS_MESSAGE };
    }
    return { success: false, reason: "auth", message: authError?.message || "nie udało się utworzyć konta." };
  }

  const userId = linkData.user.id;

  // Ten sam użytkownik Auth może mieć profil pod inną postacią adresu — takiego konta nie wolno usunąć.
  const { data: ownedProfile, error: ownedError } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (ownedError) return { success: false, reason: "profile", message: ownedError.message };
  if (ownedProfile) return { success: false, reason: "exists", message: ACCOUNT_EXISTS_MESSAGE };

  const inviteUrl = buildInviteUrl(linkData.properties, "invite");
  if (!inviteUrl) {
    await supabaseAdmin.auth.admin.deleteUser(userId);
    return { success: false, reason: "link", message: "Nie udało się wygenerować linku zaproszenia." };
  }

  const { error: profileError } = await supabaseAdmin.from("profiles").insert({
    id: userId,
    club_id: clubId,
    email,
    full_name: fullName,
    phone,
    avatar_url: avatarUrl,
    role,
    is_active: true,
  });
  if (profileError) {
    // 23505: równoległe zaproszenie zdążyło utworzyć profil, więc konto należy już do niego.
    if (profileError.code === "23505") {
      return { success: false, reason: "exists", message: ACCOUNT_EXISTS_MESSAGE };
    }
    await supabaseAdmin.auth.admin.deleteUser(userId);
    return { success: false, reason: "profile", message: profileError.message };
  }

  return { success: true, userId, inviteUrl };
}

/** Wycofuje świeżo utworzone konto razem z profilem. */
export async function deleteInvitedAccount(userId: string, clubId: string): Promise<void> {
  await supabaseAdmin.from("profiles").delete().eq("id", userId).eq("club_id", clubId);
  await supabaseAdmin.auth.admin.deleteUser(userId);
}

/**
 * Nowy link dla oczekującego zaproszenia; poprzedni przestaje działać.
 * Odmawia dla kont z ustawionym hasłem, żeby link nie pozwalał przejąć czynnego konta.
 */
export async function regenerateInviteLink(
  userId: string,
): Promise<{ success: true; inviteUrl: string } | { success: false; error: string }> {
  const { data: userData, error: userError } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (userError || !userData.user?.email) {
    return { success: false, error: "Nie znaleziono konta administratora." };
  }
  const { user } = userData;
  if (!isInvitePending(user)) {
    return { success: false, error: "To zaproszenie zostało już zaakceptowane." };
  }

  // Otwarcie linku potwierdza e-mail, a potwierdzonego konta nie da się zaprosić ponownie.
  const type: InviteLinkType = user.email_confirmed_at ? "recovery" : "invite";
  const { data, error } = await supabaseAdmin.auth.admin.generateLink({
    type,
    email: userData.user.email,
    options: { redirectTo: `${siteUrl.origin}${RESET_PATH}` },
  });
  const inviteUrl = error ? null : buildInviteUrl(data.properties, type);
  if (!inviteUrl) return { success: false, error: "Nie udało się wygenerować linku zaproszenia." };
  return { success: true, inviteUrl };
}

/** Które z podanych kont nie ustawiły jeszcze hasła. */
export async function getPendingInviteIds(userIds: string[]): Promise<Set<string>> {
  const pending = new Set<string>();
  const wanted = new Set(userIds);
  const perPage = 1000;
  for (let page = 1; wanted.size > 0; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    for (const user of data.users) {
      if (wanted.delete(user.id) && isInvitePending(user)) pending.add(user.id);
    }
    if (data.users.length < perPage) break;
  }
  return pending;
}
