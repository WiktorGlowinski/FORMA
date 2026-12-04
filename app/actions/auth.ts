'use server';

import { createClient } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { sendPasswordResetEmail } from '@/lib/brevo';
import {
  REMEMBER_SESSION_COOKIE,
  REMEMBER_SESSION_MAX_AGE,
} from '@/lib/auth-session';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';

export async function loginAction(formData: FormData) {
  const email = ((formData.get('email') as string) || '').trim();
  const password = ((formData.get('password') as string) || '').trim();
  const rememberSession = formData.get('rememberSession') === 'on';

  if (!email || !password) {
    return { success: false, error: 'Wprowadź adres e-mail i hasło.' };
  }

  const supabase = await createClient({ rememberSession });
  const { data: authData, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !authData.user) {
    return { success: false, error: 'Błędny email lub hasło.' };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', authData.user.id)
    .maybeSingle();

  if (!profile || profile.is_active === false) {
    await supabase.auth.signOut();
    const cookieStore = await cookies();
    cookieStore.delete(REMEMBER_SESSION_COOKIE);
    return { success: false, error: 'To konto jest wyłączone. Skontaktuj się z administratorem klubu.' };
  }

  const role = authData.user.app_metadata?.role || profile.role;

  let redirectTo = '/trener';
  if (role === 'master_admin') {
    redirectTo = '/master-admin';
  } else if (role === 'club_admin' || role === 'admin') {
    redirectTo = '/admin';
  } else if (role === 'coordinator' || role === 'koordynator' || role === 'analyst') {
    redirectTo = '/koordynator';
  }

  const mustChangePassword = authData.user.user_metadata?.must_change_password === true;

  const cookieStore = await cookies();
  cookieStore.set(REMEMBER_SESSION_COOKIE, rememberSession ? '1' : '0', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    ...(rememberSession ? { maxAge: REMEMBER_SESSION_MAX_AGE } : {}),
  });
  revalidatePath('/', 'layout');

  return {
    success: true,
    redirectTo: mustChangePassword ? '/ustaw-haslo' : redirectTo,
  };
}

export const signInAction = loginAction;

export async function changePasswordAction(formData: FormData) {
  const password = ((formData.get('password') as string) || '').trim();
  const confirmation = ((formData.get('confirmation') as string) || '').trim();

  if (password.length < 6) {
    return { success: false, error: 'Hasło musi mieć co najmniej 6 znaków.' };
  }
  if (password !== confirmation) {
    return { success: false, error: 'Hasła muszą być identyczne.' };
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return { success: false, error: 'Sesja wygasła. Zaloguj się ponownie.' };

  const { error } = await supabase.auth.updateUser({
    password,
    data: { ...user.user_metadata, must_change_password: false },
  });
  if (error) return { success: false, error: error.message };

  return { success: true };
}

export async function requestPasswordResetAction(formData: FormData) {
  const email = ((formData.get('email') as string) || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, error: 'Wprowadź poprawny adres e-mail.' };
  }

  const requestHeaders = await headers();
  const referer = requestHeaders.get('referer');
  const requestOrigin = requestHeaders.get('origin');
  let refererOrigin: string | null = null;
  if (referer) {
    try {
      refererOrigin = new URL(referer).origin;
    } catch {
      refererOrigin = null;
    }
  }
  const origin = requestOrigin || refererOrigin;
  if (!origin) return { success: false, error: 'Nie udało się ustalić adresu aplikacji.' };

  const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/^['"]|['"]$/g, '');
  const isLocalOrigin =
    process.env.NODE_ENV !== 'production' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

  const normalizeOrigin = (raw?: string | null): string | null => {
    if (!raw) return null;
    const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      return new URL(withProtocol).origin;
    } catch {
      return null;
    }
  };

  let allowedOrigin: string;
  if (isLocalOrigin) {
    allowedOrigin = origin;
  } else {
    const allowedOrigins = new Set(
      [
        normalizeOrigin(configuredAppUrl),
        normalizeOrigin(process.env.VERCEL_URL),
        normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL),
      ].filter((value): value is string => Boolean(value))
    );

    if (allowedOrigins.size > 0) {
      if (!allowedOrigins.has(origin)) {
        return { success: false, error: 'Nieprawidłowy adres aplikacji.' };
      }
      allowedOrigin = origin;
    } else {
      const parsedOrigin = normalizeOrigin(origin);
      if (!parsedOrigin) {
        return { success: false, error: 'Nieprawidłowy adres aplikacji.' };
      }
      allowedOrigin = parsedOrigin;
    }
  }

  const redirectTo = `${allowedOrigin}/reset-hasla`;
  const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo },
  });

  if (linkError) {
    const isNotFound =
      linkError.status === 404 ||
      linkError.code === 'user_not_found' ||
      linkError.message?.toLowerCase().includes('user not found');
    if (isNotFound) {
      return { success: true };
    }
    console.error('[auth] generateLink recovery error:', linkError);
    return { success: false, error: 'Nie udało się wysłać wiadomości resetującej.' };
  }

  const hashedToken = linkData?.properties?.hashed_token;
  const actionLink = linkData?.properties?.action_link;
  const resetUrl = hashedToken
    ? `${allowedOrigin}/reset-hasla?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`
    : actionLink;

  if (!resetUrl) {
    console.error('[auth] generateLink returned no token or action_link');
    return { success: false, error: 'Nie udało się wysłać wiadomości resetującej.' };
  }

  try {
    await sendPasswordResetEmail({ to: email, resetUrl });
  } catch (err) {
    console.error('[auth] Brevo password reset email error:', err);
    return { success: false, error: 'Nie udało się wysłać wiadomości resetującej.' };
  }

  return { success: true };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const cookieStore = await cookies();
  cookieStore.delete(REMEMBER_SESSION_COOKIE);
  revalidatePath('/', 'layout');
  redirect(`/login?logout=${crypto.randomUUID()}`);
}

/**
 * Zoptymalizowany kontekst sesji z pamięcią podręczną per-request (React cache)
 */
export const getSessionContext = cache(async () => {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) return null;

  const metaRole = user.app_metadata?.role;
  const metaClubId = user.app_metadata?.club_id;

  if (metaRole && metaClubId) {
    const { data: gate } = await supabase
      .from('profiles')
      .select('is_active')
      .eq('id', user.id)
      .maybeSingle();

    if (!gate || gate.is_active === false) return null;

    return {
      userId: user.id,
      clubId: metaClubId,
      role: metaRole,
      name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Użytkownik',
    };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('club_id, role, full_name, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (profile && profile.is_active !== false) {
    return {
      userId: user.id,
      clubId: profile.club_id,
      role: profile.role,
      name: profile.full_name || 'Użytkownik',
    };
  }

  return null;
});