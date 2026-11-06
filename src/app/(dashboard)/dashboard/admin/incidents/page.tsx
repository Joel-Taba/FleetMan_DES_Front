import { Suspense } from "react";
import { AdminIncidentsView } from "@/components/dashboard/views/AdminIncidentsView";

export const metadata = { title: "Incidents | FleetMan" };

export default function Page() {
  return (
    <Suspense>
      <AdminIncidentsView />
    </Suspense>
  );
}
