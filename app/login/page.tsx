import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import LoginPageClient from "@/components/login-page-client";
import { LoginFormSkeleton } from "@/components/skeletons";
import { getHomePathForRole } from "@/lib/access";
import { createClient } from "@/lib/supabase-server";

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <Suspense fallback={<LoginFormSkeleton />}>
      <LoginPageWithLogoutToken searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginPageWithLogoutToken({ searchParams }: LoginPageProps) {
  await connection();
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
