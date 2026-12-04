import { Suspense } from "react";
import LoginPageClient from "@/components/login-page-client";

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <Suspense fallback={<LoginPageClient key="default" />}>
      <LoginPageWithLogoutToken searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginPageWithLogoutToken({ searchParams }: LoginPageProps) {
  const { logout } = await searchParams;
  const logoutToken = Array.isArray(logout) ? logout[0] : logout;

  return <LoginPageClient key={logoutToken ?? "default"} />;
}
