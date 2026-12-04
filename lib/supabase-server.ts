import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { REMEMBER_SESSION_COOKIE } from '@/lib/auth-session';

export async function createClient(options: { rememberSession?: boolean } = {}) {
  const cookieStore = await cookies();
  const rememberSession =
    options.rememberSession ??
    (cookieStore.get(REMEMBER_SESSION_COOKIE)?.value !== '0');

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              const cookieOptions = { ...options };
              if (!rememberSession && cookieOptions.maxAge !== 0) {
                delete cookieOptions.maxAge;
              }
              cookieStore.set(name, value, cookieOptions);
            });
          } catch {
            // Celowo ignorowane w Server Components (Next.js nie pozwala tam na modyfikację ciasteczek)
          }
        },
      },
    }
  );
}