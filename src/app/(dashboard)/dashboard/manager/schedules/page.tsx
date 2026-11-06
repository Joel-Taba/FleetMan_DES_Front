import { Suspense } from "react";
import { SchedulesList } from "@/components/dashboard/views/SchedulesList";

export default function Page() {
  return (
    <Suspense>
      <SchedulesList />
    </Suspense>
  );
}
