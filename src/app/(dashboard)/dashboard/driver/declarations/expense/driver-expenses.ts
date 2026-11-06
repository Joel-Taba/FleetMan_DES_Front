// Dépenses déclarées par le chauffeur (péage, amende, autre), lues par GET /api/v1/budget/expenses/mine.
// Repli pour un serveur plus ancien sans cette route : identifiants retenus dans ce navigateur et ceux
// portés par ses notifications (EXPENSE_APPROVED / EXPENSE_REJECTED), relus un par un.
import { getCurrentUser } from "@/lib/auth/session";
import { fetchExpenseById } from "@/lib/api/manager";
import { apiFetch } from "@/lib/api/mock-wrapper";
import type { ExpenseResponse, ExpenseType } from "@/lib/api/types/manager";
import { fetchNotifications } from "@/lib/notifications/api";

export const DRIVER_EXPENSE_TYPES = ["TOLL", "FINE", "OTHER"] as const satisfies readonly ExpenseType[];
export type DriverExpenseType = (typeof DRIVER_EXPENSE_TYPES)[number];

export const DRIVER_EXPENSE_LABEL: Record<DriverExpenseType, string> = {
  TOLL: "Péage",
  FINE: "Amende",
  OTHER: "Autre",
};

const LIMIT = 20;
const keyOf = (userId: string) => `fm:my-expenses:${userId}`;

function readIds(userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(keyOf(userId));
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeIds(userId: string, ids: string[]) {
  try {
    window.localStorage.setItem(keyOf(userId), JSON.stringify(ids.slice(0, LIMIT)));
  } catch {
    // Stockage indisponible (navigation privée) : la dépense reste visible via les notifications.
  }
}

/** Retient une dépense créée depuis ce navigateur. */
export function rememberDriverExpense(id: string) {
  const userId = getCurrentUser()?.id;
  if (!userId || !id) return;
  writeIds(userId, [id, ...readIds(userId).filter((x) => x !== id)]);
}

/** Dépenses manuelles du chauffeur, statut à jour (les plus récentes d'abord). */
export async function fetchMyDeclaredExpenses(): Promise<ExpenseResponse[]> {
  const userId = getCurrentUser()?.id;
  if (!userId) return [];
  try {
    const mine = await apiFetch<ExpenseResponse[]>("/api/v1/budget/expenses/mine");
    return (mine ?? [])
      .filter((e) => e.sourceType === "MANUAL" && (DRIVER_EXPENSE_TYPES as readonly string[]).includes(e.expenseType))
      .sort((a, b) => String(b.expenseDate ?? b.createdAt).localeCompare(String(a.expenseDate ?? a.createdAt)))
      .slice(0, LIMIT);
  } catch (err) {
    // Route absente (ancien serveur) : repli sur les identifiants connus.
    const status = (err as { status?: number } | null)?.status;
    if (status !== 404 && status !== 405) throw err;
  }
  const local = readIds(userId);
  const notified: string[] = [];
  try {
    const page = await fetchNotifications(0, 50);
    for (const n of page.content) {
      const event = (n.event ?? "").toUpperCase();
      const d = n.data;
      if (!event.startsWith("EXPENSE_") || !d.expenseId || d.fuelRechargeId || d.maintenanceId) continue;
      if (!local.includes(d.expenseId) && !notified.includes(d.expenseId)) notified.push(d.expenseId);
    }
  } catch {
    // Notifications indisponibles : seules les dépenses retenues localement sont relues.
  }
  const ids = [...local, ...notified].slice(0, LIMIT);
  if (ids.length === 0) return [];
  const results = await Promise.allSettled(ids.map((id) => fetchExpenseById(id)));
  const gone = ids.filter((_, i) => {
    const r = results[i];
    const status = r.status === "rejected" ? (r.reason as { status?: number } | null)?.status : undefined;
    return status === 404 || status === 403;
  });
  if (gone.length > 0) writeIds(userId, local.filter((id) => !gone.includes(id)));
  return results
    .flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []))
    .filter((e) => e.sourceType === "MANUAL" && (DRIVER_EXPENSE_TYPES as readonly string[]).includes(e.expenseType))
    .sort((a, b) => (b.expenseDate ?? "").localeCompare(a.expenseDate ?? ""));
}
