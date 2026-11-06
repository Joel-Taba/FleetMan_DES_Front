import { Suspense } from "react";
import { AdminTrips } from "@/components/dashboard/views/AdminRegistry";

export const metadata = { title: "Trips | FleetMan" };

export default function Page() {
  return (
    <Suspense>
      <AdminTrips />
    </Suspense>
  );
}
