import { IncidentDetail } from "@/components/dashboard/views/IncidentDetail";

export const metadata = { title: "Incident | FleetMan" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IncidentDetail id={id} canManage={false} backHref="/dashboard/admin/incidents" />;
}
