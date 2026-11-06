import type { ReactNode } from "react";
import { DriverOnboardingGate } from "@/components/driver/OnboardingGate";

export default function DriverLayout({ children }: { children: ReactNode }) {
  return <DriverOnboardingGate>{children}</DriverOnboardingGate>;
}
