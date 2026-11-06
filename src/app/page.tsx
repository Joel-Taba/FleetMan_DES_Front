import { Header } from "@/components/fleetman/Header";
import { PricingSection } from "@/components/fleetman/PricingSection";
import { Footer } from "@/components/fleetman/Footer";
import {
  DayTimeline,
  GettingStarted,
  LandingClosing,
  LandingFaq,
  LandingHero,
  ModuleGrid,
  RoleSplit,
} from "@/components/fleetman/landing/LandingSections";

export default function HomePage() {
  return (
    <main>
      <Header />
      <LandingHero />
      <RoleSplit />
      <DayTimeline />
      <ModuleGrid />
      <GettingStarted />
      <PricingSection />
      <LandingFaq />
      <LandingClosing />
      <Footer />
    </main>
  );
}
