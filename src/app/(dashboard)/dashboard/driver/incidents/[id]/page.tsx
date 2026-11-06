import { DriverIncidentDetail } from "@/components/dashboard/views/DriverIncidentDetail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DriverIncidentDetail id={id} />;
}
