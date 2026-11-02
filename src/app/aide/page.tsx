import type { Metadata } from "next";
import { AideContent } from "@/components/fleetman/AideContent";

export const metadata: Metadata = {
  title: "Help center — FleetMan",
};

export default function AidePage() {
  return <AideContent />;
}
