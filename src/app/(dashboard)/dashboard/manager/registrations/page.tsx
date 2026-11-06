import { Suspense } from "react";
import { DriverRegistrations } from "@/components/dashboard/views/DriverRegistrations";

export const metadata = { title: "Inscriptions | FleetMan" };

export default function ManagerRegistrationsPage() {
  return (
    <Suspense>
      <DriverRegistrations />
    </Suspense>
  );
}
