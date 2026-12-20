import { PitchHome } from "@/components/landing/pitch-home";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ocena zawodników po treningu dla klubów piłkarskich",
  description:
    "FORMA pomaga klubom piłkarskim oceniać zawodników po treningu względem ich własnego poziomu, śledzić ich historię i zbierać dobrowolne ankiety.",
  alternates: { canonical: "/" },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "FORMA",
  applicationCategory: "SportsApplication",
  description:
    "Narzędzie dla klubów piłkarskich do oceny zawodników po treningu, prowadzenia historii i zbierania dobrowolnych ankiet.",
  inLanguage: "pl",
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <PitchHome />
    </>
  );
}