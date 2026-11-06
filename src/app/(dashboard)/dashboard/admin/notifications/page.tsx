import { NotificationsFeed } from "@/components/dashboard/views/NotificationsFeed";

export const metadata = { title: "Notifications | FleetMan" };

export default function Page() {
  return <NotificationsFeed viewer="admin" />;
}
