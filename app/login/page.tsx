import { Suspense } from "react";
import { redirect } from "next/navigation";
import LoginPageClient from "@/components/login-page-client";
import { getHomePathForRole } from "@/lib/access";
import { createClient } from "@/lib/supabase-server";

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <Suspense fallback={<LoginRedirectLoading />}>
      <LoginPageWithLogoutToken searchParams={searchParams} />
    </Suspense>
  );
}

function LoginRedirectLoading() {
  return (
    <main className="flex min-h-screen animate-in fade-in duration-300 items-center justify-center bg-background px-4">
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-3 rounded-xl border-2 border-foreground/15 bg-card px-5 py-4 font-medium text-foreground shadow-sm"
      >
        <span
          aria-hidden="true"
          className="size-5 shrink-0 animate-spin rounded-full border-2 border-primary/25 border-t-primary"
        />
        <span>Przekierowywanie do panelu sztabu</span>
      </div>
    </main>
  );
}

async function LoginPageWithLogoutToken({ searchParams }: LoginPageProps) {
  const { logout } = await searchParams;
  const logoutToken = Array.isArray(logout) ? logout[0] : logout;

  if (logout === undefined) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, is_active")
        .eq("id", user.id)
        .maybeSingle();

      if (profile && profile.is_active !== false) {
        if (user.user_metadata?.must_change_password === true) {
          redirect("/ustaw-haslo");
        }
        redirect(getHomePathForRole(profile.role));
      }
    }
  }

  return <LoginPageClient key={logoutToken ?? "default"} />;
}
