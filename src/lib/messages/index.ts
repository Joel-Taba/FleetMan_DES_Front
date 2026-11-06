"use client";

/**
 * Messagerie gestionnaire ↔ chauffeur : règles partagées par l'écran du gestionnaire et celui du
 * chauffeur (taille maximale, envoi au clavier, regroupement par jour, lecture des notifications).
 */

import { useCallback, useEffect, useState } from "react";
import type { DriverMessage } from "@/lib/api/types/manager";
import { appLocale } from "@/lib/i18n-messages";
import { useNotificationCenter } from "@/lib/notifications/hooks";
import type { AppNotification } from "@/lib/notifications/api";

/** Taille maximale d'un message (même règle que le serveur). */
export const MESSAGE_MAX_LENGTH = 2000;

/** Intervalle de relecture des fils et conversations. */
export const MESSAGES_REFRESH_MS = 20_000;

/** Heure d'un message (HH:mm). */
export function messageTime(iso: string) {
  return new Date(iso).toLocaleTimeString(appLocale(), { hour: "2-digit", minute: "2-digit" });
}

function dayKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Libellé d'un jour du fil : « Aujourd'hui », « Hier » ou la date complète. */
export function messageDayLabel(iso: string, t: (s: string) => string) {
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(iso) === dayKey(now.toISOString())) return t("Aujourd'hui");
  if (dayKey(iso) === dayKey(yesterday.toISOString())) return t("Hier");
  return new Date(iso).toLocaleDateString(appLocale(), { weekday: "long", day: "numeric", month: "long" });
}

/** Messages regroupés par jour, dans l'ordre du fil. */
export function groupMessagesByDay(messages: DriverMessage[]) {
  const groups: { key: string; first: string; items: DriverMessage[] }[] = [];
  for (const m of messages) {
    const key = dayKey(m.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(m);
    else groups.push({ key, first: m.createdAt, items: [m] });
  }
  return groups;
}

/** Initiales d'un nom affiché (pastille d'avatar). */
export function nameInitials(name: string | null | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");
}

/** Recherche insensible à la casse et aux accents. */
export function normalizeSearch(s: string | null | undefined) {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function isQueued(result: unknown) {
  return Boolean(result && typeof result === "object" && "queued" in result && (result as { queued?: unknown }).queued);
}

/**
 * Saisie d'un message : Entrée envoie, Maj+Entrée passe à la ligne. `send` reçoit le texte nettoyé ;
 * hors ligne, la requête est mise en file et `queued` passe à vrai.
 */
export function useMessageComposer(send: (body: string) => Promise<unknown>, onSent?: () => void) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);
  const body = text.trim();
  const canSend = body.length > 0 && text.length <= MESSAGE_MAX_LENGTH && !sending;

  const submit = useCallback(async () => {
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      const result = await send(body);
      setQueued(isQueued(result));
      setText("");
      onSent?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible.");
    } finally {
      setSending(false);
    }
  }, [body, canSend, send, onSent]);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        void submit();
      }
    },
    [submit]
  );

  return {
    text,
    setText: (value: string) => {
      setText(value.slice(0, MESSAGE_MAX_LENGTH));
      setError(null);
      setQueued(false);
    },
    reset: () => {
      setText("");
      setError(null);
      setQueued(false);
    },
    sending,
    error,
    queued,
    canSend,
    submit,
    onKeyDown,
  };
}

function isMessageNotification(n: AppNotification) {
  return (n.event ?? n.data?.type ?? "").toUpperCase() === "MESSAGE_RECEIVED" || Boolean(n.data?.messageId);
}

/**
 * Marque lues les notifications « message reçu » d'une conversation ouverte (cloche à jour).
 * `driverId` : conversation affichée ; "*" pour toutes (espace chauffeur) ; null pour ne rien faire.
 */
export function useClearMessageNotifications(driverId: string | null) {
  const center = useNotificationCenter(Boolean(driverId));
  const { items, markRead } = center;
  useEffect(() => {
    if (!driverId) return;
    for (const n of items) {
      if (!n.read && isMessageNotification(n) && (driverId === "*" || n.data?.driverId === driverId)) {
        void markRead(n.id);
      }
    }
  }, [driverId, items, markRead]);
  return center.refetch;
}
