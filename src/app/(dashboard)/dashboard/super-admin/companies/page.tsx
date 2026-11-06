import { Suspense } from "react";
import { BillingCompanies } from "@/components/dashboard/views/BillingCompanies";

export const metadata = { title: "Companies | FleetMan" };

export default function Page() {
  return (
    <Suspense>
      <BillingCompanies />
    </Suspense>
  );
}
