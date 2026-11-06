import { apiFetch } from "@/lib/api/mock-wrapper";

/**
 * Notification in-app (GET /api/v1/notifications). `data` reprend le contrat du serveur :
 * { type: "<EVENEMENT>", "<entite>Id": "<uuid>", ... } (incidentId, tripId, maintenanceId...).
 */
export type AppNotification = {
  id: string;
  title: string;
  message: string;
  /** Niveau : INFO, SUCCESS, WARNING. */
  level: string | null;
  /** Code d'événement (data.type), ex. FUEL_DECLARED. */
  event: string | null;
  read: boolean;
  createdAt: string | null;
  data: Record<string, string>;
};

type RawNotification = {
  id: string;
  title?: string | null;
  message?: string | null;
  type?: string | null;
  event?: string | null;
  read?: boolean;
  isRead?: boolean;
  createdAt?: string | null;
  data?: Record<string, unknown> | null;
  dataJson?: string | null;
};

type RawPage = {
  content?: RawNotification[];
  totalElements?: number;
  totalPages?: number;
  currentPage?: number;
  unreadCount?: number;
};

export type NotificationPage = {
  content: AppNotification[];
  totalElements: number;
  totalPages: number;
  currentPage: number;
  unreadCount: number;
};

function parseData(raw: RawNotification): Record<string, string> {
  let source: Record<string, unknown> | null = raw.data && typeof raw.data === "object" ? raw.data : null;
  if (!source && raw.dataJson) {
    try {
      const parsed: unknown = JSON.parse(raw.dataJson);
      source = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      source = null;
    }
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(source ?? {})) {
    if (v != null) out[k] = String(v);
  }
  return out;
}

export function normalizeNotification(raw: RawNotification): AppNotification {
  const data = parseData(raw);
  return {
    id: raw.id,
    title: raw.title ?? "",
    message: raw.message ?? "",
    level: raw.type ?? null,
    event: raw.event ?? data.type ?? null,
    read: Boolean(raw.read ?? raw.isRead),
    createdAt: raw.createdAt ?? null,
    data,
  };
}

export async function fetchNotifications(page = 0, size = 50): Promise<NotificationPage> {
  const raw = await apiFetch<RawPage>(`/api/v1/notifications?page=${page}&size=${size}`);
  const content = (raw?.content ?? []).map(normalizeNotification);
  return {
    content,
    totalElements: raw?.totalElements ?? content.length,
    totalPages: raw?.totalPages ?? 1,
    currentPage: raw?.currentPage ?? page,
    unreadCount: raw?.unreadCount ?? content.filter((n) => !n.read).length,
  };
}

export async function fetchUnreadNotificationCount(): Promise<number> {
  const res = await apiFetch<{ count?: number }>("/api/v1/notifications/unread-count");
  return Number(res?.count ?? 0);
}

export function markNotificationRead(id: string) {
  return apiFetch<unknown>(`/api/v1/notifications/${id}/read`, { method: "PATCH" });
}

export function markAllNotificationsRead() {
  return apiFetch<{ updated: number }>("/api/v1/notifications/read-all", { method: "PATCH" });
}
