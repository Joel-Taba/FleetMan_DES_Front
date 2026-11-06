import { BillingCompanyDetail } from "@/components/dashboard/views/BillingCompanyDetail";

export const metadata = { title: "Company | FleetMan" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BillingCompanyDetail id={id} />;
}
