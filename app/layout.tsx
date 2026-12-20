import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Geist, Geist_Mono } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { ThemeToggle } from "@/components/ui/theme-toggle";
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
  title: "Forma — ocena zawodników po treningu",
  description:
    "Klubowa strona startowa szybkiej oceny po treningu. Skala minus, zero i plus odnosi się do własnego poziomu zawodnika, nie do rankingu drużyny.",
  applicationName: "FORMA",
  appleWebApp: { capable: true, title: "FORMA", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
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
