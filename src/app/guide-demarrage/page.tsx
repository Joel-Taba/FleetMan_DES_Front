import type { Metadata } from "next";
import { GuideContent } from "@/components/fleetman/GuideContent";

export const metadata: Metadata = {
  title: "Getting started — FleetMan",
};

export default function GuideDemarragePage() {
  return <GuideContent />;
}
