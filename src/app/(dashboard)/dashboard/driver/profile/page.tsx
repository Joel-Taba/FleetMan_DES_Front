import { AccountSettings } from "@/components/dashboard/views/AccountSettings";
import { DriverOfflineSection } from "@/components/offline/DriverOfflineSection";
import { DriverProfileIntro } from "@/components/driver/DriverProfileIntro";

export default function Page() {
  return (
    <>
      <DriverProfileIntro />
      <DriverOfflineSection />
      <AccountSettings />
    </>
  );
}
