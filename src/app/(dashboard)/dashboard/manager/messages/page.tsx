import { Suspense } from "react";
import { ManagerMessages } from "@/components/dashboard/views/ManagerMessages";

export const metadata = { title: "Messages | FleetMan" };

export default function ManagerMessagesPage() {
  return (
    <Suspense>
      <ManagerMessages />
    </Suspense>
  );
}
