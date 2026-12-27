import { SiteFooter } from "@/components/landing/site-footer";
import { BallMark, PitchArt } from "@/components/landing/mark";
import { SiteHeader } from "@/components/landing/site-header";
import { AssistantSection } from "@/components/landing/sections/assistant";
import { DataSafetySection } from "@/components/landing/sections/data-safety";
import { FeaturesSection } from "@/components/landing/sections/features";
import { FinalCtaSection } from "@/components/landing/sections/final-cta";
import { HeroSection } from "@/components/landing/sections/hero";
import { PhoneSection } from "@/components/landing/sections/phone";
import { RoleDataSection } from "@/components/landing/sections/role-data";
import { RolesSection } from "@/components/landing/sections/roles";
import { ScaleSection } from "@/components/landing/sections/scale";
import { SessionPlansSection } from "@/components/landing/sections/session-plans";
import { StepsSection } from "@/components/landing/sections/steps";
import { SurveySection } from "@/components/landing/sections/survey";

/** Strona główna: tylko kolejność sekcji. Treść jest w components/landing/sections/ i copy.ts. */
export function PitchHome() {
  return (
    <div id="gora" className="relative flex min-h-full flex-1 flex-col">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <PitchArt className="absolute top-24 -right-[18%] hidden w-[680px] text-foreground/10 lg:block" />
        <BallMark className="absolute top-[38rem] left-[6%] hidden size-16 text-foreground/10 lg:block" />
      </div>

      <SiteHeader />

      <main className="flex-1">
        <HeroSection />

        <div className="mx-auto flex max-w-6xl flex-col gap-20 px-4 py-6 sm:px-6 sm:py-10">
          <FeaturesSection />
          <StepsSection />
          <SessionPlansSection />
          <ScaleSection />
          <SurveySection />
          <RoleDataSection />
          <AssistantSection />
          <PhoneSection />
          <RolesSection />
          <DataSafetySection />
          <FinalCtaSection />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
