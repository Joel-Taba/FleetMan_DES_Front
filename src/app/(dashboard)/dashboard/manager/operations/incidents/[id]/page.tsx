import { IncidentDetail } from "@/components/dashboard/views/IncidentDetail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IncidentDetail id={id} canManage backHref="/dashboard/manager/operations/incidents" />;
}
