import { Suspense } from "react";
import { AdminDrivers } from "@/components/dashboard/views/AdminRegistry";

export const metadata = { title: "Drivers | FleetMan" };

export default function Page() {
  return (
    <Suspense>
      <AdminDrivers />
    </Suspense>
  );
}
