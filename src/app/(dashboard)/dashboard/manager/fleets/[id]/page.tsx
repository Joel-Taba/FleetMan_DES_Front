import { FleetDetail } from "@/components/dashboard/views/FleetDetail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FleetDetail id={id} />;
}
