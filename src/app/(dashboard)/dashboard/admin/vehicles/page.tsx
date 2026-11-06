import { Suspense } from "react";
import { AdminVehicles } from "@/components/dashboard/views/AdminRegistry";

export const metadata = { title: "Vehicles | FleetMan" };

export default function Page() {
  return (
    <Suspense>
      <AdminVehicles />
    </Suspense>
  );
}
