import { CompanyOrganization } from "@/components/dashboard/views/CompanyOrganization";

export const metadata = { title: "Organization | FleetMan" };

export default function Page() {
  return <CompanyOrganization readOnly />;
}
