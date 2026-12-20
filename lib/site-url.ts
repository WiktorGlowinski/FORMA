

const FALLBACK_URL = "http://localhost:3000";

function normalizeUrl(raw?: string | null): URL | null {
  const value = raw?.trim().replace(/^['"]|['"]$/g, "").replace(/\/+$/, "");
  if (!value) return null;
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    return new URL(withProtocol);
  } catch {
    return null;
  }
}

export const siteUrl: URL =
  normalizeUrl(process.env.NEXT_PUBLIC_APP_URL) ??
  normalizeUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL) ??
  normalizeUrl(process.env.VERCEL_URL) ??
  new URL(FALLBACK_URL);