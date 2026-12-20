import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Geist, Geist_Mono } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

const barlow = Barlow_Condensed({
  weight: ["500", "600", "700"],
  subsets: ["latin", "latin-ext"],
  variable: "--font-barlow",
});

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: {
    default: "Ocena zawodników po treningu dla klubów piłkarskich",
    template: "%s — FORMA",
  },
  description:
    "FORMA pomaga klubom piłkarskim zapisywać ocenę zawodników po treningu względem ich własnego poziomu, bez tworzenia rankingu drużyny.",
  applicationName: "FORMA",
  appleWebApp: { capable: true, title: "FORMA", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/icons/apple-touch-icon.png" },
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "FORMA",
    title: "Ocena zawodników po treningu dla klubów piłkarskich — FORMA",
    description:
      "FORMA pomaga klubom piłkarskim zapisywać ocenę zawodników po treningu względem ich własnego poziomu, bez tworzenia rankingu drużyny.",
    locale: "pl_PL",
  },
  twitter: {
    card: "summary_large_image",
    title: "Ocena zawodników po treningu dla klubów piłkarskich — FORMA",
    description:
      "FORMA pomaga klubom piłkarskim zapisywać ocenę zawodników po treningu względem ich własnego poziomu, bez tworzenia rankingu drużyny.",
    images: ["/opengraph-image"],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#174c35" },
    { media: "(prefers-color-scheme: dark)", color: "#0f2a1f" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pl"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} ${barlow.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <ServiceWorkerRegister />
        <ThemeToggle />
      </body>
    </html>
  );
}
