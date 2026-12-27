import { PitchHome } from "@/components/landing/pitch-home";
import { FEATURES } from "@/components/landing/copy";
import type { Metadata } from "next";

const DESCRIPTION =
  "FORMA dla klubów piłkarskich: konspekty treningowe, szybka ocena zawodników po treningu, ankiety samopoczucia, asystent AI i aplikacja na telefon.";

export const metadata: Metadata = {
  title: "Ocena zawodników po treningu dla klubów piłkarskich",
  description: DESCRIPTION,
  alternates: { canonical: "/" },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "FORMA",
  applicationCategory: "SportsApplication",
  description: DESCRIPTION,
  featureList: FEATURES.items.map((feature) => feature.title),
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
