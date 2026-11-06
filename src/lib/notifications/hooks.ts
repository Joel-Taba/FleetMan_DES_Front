"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
} from "./api";

const CHANGED = "fm:notifications-changed";
const POLL_MS = 45_000;

/** Prévient les cloches qu'une notification a été lue (badge à jour sans attendre le prochain cycle). */
export function signalNotificationsChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGED));
}

/** Relance `load` périodiquement, au retour sur l'onglet et quand une notification change. */
function useRefreshTriggers(load: () => void, enabled: boolean, intervalMs: number) {
  useEffect(() => {
    if (!enabled) return;
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, intervalMs);
    const onFocus = () => load();
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener(CHANGED, onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(CHANGED, onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, enabled, intervalMs]);
}

/** Nombre de notifications non lues de l'utilisateur connecté (cloches web). */
export function useUnreadNotificationCount(enabled = true, intervalMs = POLL_MS) {
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    fetchUnreadNotificationCount()
      .then(setCount)
      .catch(() => undefined);
  }, []);
  useRefreshTriggers(load, enabled, intervalMs);
  return enabled ? count : 0;
}

/** Liste des notifications avec lecture d'une ou de toutes (mise à jour optimiste). */
export function useNotificationCenter(enabled = true) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  const load = useCallback(() => {
    fetchNotifications(0, 50)
      .then((page) => {
        setItems(page.content);
        setError(null);
        loaded.current = true;
      })
      .catch((e: unknown) => {
        if (!loaded.current) setError(e instanceof Error ? e.message : "Erreur de chargement");
      })
      .finally(() => setLoading(false));
  }, []);
  useRefreshTriggers(load, enabled, 60_000);

  const markRead = useCallback(async (id: string) => {
    setItems((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try {
      await markNotificationRead(id);
    } finally {
      signalNotificationsChanged();
    }
  }, []);

  const markAllRead = useCallback(async () => {
    setItems((list) => list.map((n) => ({ ...n, read: true })));
    try {
      await markAllNotificationsRead();
    } finally {
      signalNotificationsChanged();
    }
  }, []);

  return {
    items,
    loading,
    error,
    unread: items.filter((n) => !n.read).length,
    refetch: load,
    markRead,
    markAllRead,
  };
}
