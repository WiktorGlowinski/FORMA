const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
const vercelUrl = process.env.VERCEL_URL?.trim();

export const siteUrl = new URL(
  configuredUrl || (vercelUrl ? `https://${vercelUrl}` : "http://localhost:3000"),
);
