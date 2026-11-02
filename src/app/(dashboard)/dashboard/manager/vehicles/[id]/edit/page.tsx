import { VehicleEdit } from "@/components/dashboard/views/VehicleEdit";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VehicleEdit id={id} />;
}
