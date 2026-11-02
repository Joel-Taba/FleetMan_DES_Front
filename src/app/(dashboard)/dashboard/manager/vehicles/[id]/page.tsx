import { VehicleDetailView } from "@/components/dashboard/views/VehicleDetailView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VehicleDetailView id={id} />;
}
