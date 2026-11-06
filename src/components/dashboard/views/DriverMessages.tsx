"use client";

import { useEffect, useMemo, useRef } from "react";
import { Check, CheckCheck, Loader2, Megaphone, MessageSquare, Send } from "lucide-react";
import { DataGate } from "../DataGate";
import { GlassCard, GlassEmpty, GlassNotice, ScreenTitle, glassTextareaClass } from "@/components/driver/glass";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchMyMessages, sendMessageToManager } from "@/lib/api/manager";
import type { DriverMessage } from "@/lib/api/types/manager";
import { useLang } from "@/lib/i18n";
import {
  MESSAGES_REFRESH_MS,
  MESSAGE_MAX_LENGTH,
  groupMessagesByDay,
  messageDayLabel,
  messageTime,
  useClearMessageNotifications,
  useMessageComposer,
} from "@/lib/messages";
import { useAutoRefresh } from "@/lib/trips/useAutoRefresh";
import { cn } from "@/lib/utils";

/** Messagerie du chauffeur : son fil avec le gestionnaire de sa flotte. */
export function DriverMessages() {
  const { t } = useLang();
  const thread = useApiQuery(fetchMyMessages, []);
  const refreshNotifications = useClearMessageNotifications("*");
  const refetch = thread.refetch;

  useAutoRefresh(() => {
    void refetch();
    refreshNotifications();
  }, true, MESSAGES_REFRESH_MS);

  const messages = useMemo(() => thread.data ?? [], [thread.data]);
  const groups = useMemo(() => groupMessagesByDay(messages), [messages]);
  const managerName = messages.find((m) => !m.fromDriver)?.senderName ?? null;
  const composer = useMessageComposer(sendMessageToManager, () => void refetch());

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  return (
    <div className="space-y-4">
      <ScreenTitle
        title={t("Messages")}
        subtitle={managerName ?? t("Votre gestionnaire de flotte")}
        backHref="/dashboard/driver"
      />

      <DataGate loading={thread.loading && messages.length === 0} error={thread.error}>
        {messages.length === 0 ? (
          <GlassEmpty
            icon={MessageSquare}
            title={t("Aucun message")}
            text={t("Écrivez à votre gestionnaire : il est notifié de chaque message.")}
          />
        ) : (
          <GlassCard className="p-0">
            <div ref={scrollRef} className="max-h-[calc(100dvh-24rem)] min-h-[14rem] space-y-5 overflow-y-auto px-3 py-4">
              {groups.map((g) => (
                <div key={g.key} className="space-y-2">
                  <div className="flex justify-center">
                    <span className="rounded-full border border-white/10 bg-white/10 px-3 py-1 text-[11px] font-medium capitalize text-white/70">
                      {messageDayLabel(g.first, t)}
                    </span>
                  </div>
                  {g.items.map((m) => (
                    <GlassBubble key={m.id} message={m} />
                  ))}
                </div>
              ))}
            </div>
          </GlassCard>
        )}
      </DataGate>

      <GlassCard className="p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void composer.submit();
          }}
        >
          {composer.error ? <GlassNotice tone="danger" className="mb-2">{t(composer.error)}</GlassNotice> : null}
          {composer.queued ? (
            <GlassNotice tone="warning" className="mb-2">{t("Hors ligne : le message partira au retour du réseau.")}</GlassNotice>
          ) : null}
          <div className="flex items-end gap-2">
            <textarea
              value={composer.text}
              onChange={(e) => composer.setText(e.target.value)}
              onKeyDown={composer.onKeyDown}
              maxLength={MESSAGE_MAX_LENGTH}
              rows={2}
              placeholder={t("Écrire à mon gestionnaire…")}
              aria-label={t("Votre message")}
              className={cn(glassTextareaClass, "max-h-40 min-h-[48px] resize-none")}
            />
            <button
              type="submit"
              disabled={!composer.canSend}
              aria-label={t("Envoyer")}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#A9DBFB] to-[#5BB4F0] text-[#0A2334] shadow-[0_12px_30px_-12px_rgba(91,180,240,0.85),inset_0_1px_0_rgba(255,255,255,0.6)] transition active:scale-95 disabled:opacity-50"
            >
              {composer.sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
            </button>
          </div>
          <p className={cn("mt-1.5 text-right text-[11px] tabular-nums text-white/50", composer.text.length >= MESSAGE_MAX_LENGTH && "text-[#FCA5A5]")}>
            {composer.text.length} / {MESSAGE_MAX_LENGTH}
          </p>
        </form>
      </GlassCard>
    </div>
  );
}

function GlassBubble({ message: m }: { message: DriverMessage }) {
  const { t } = useLang();
  const mine = m.fromDriver;
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-[20px] px-3.5 py-2",
          mine
            ? "rounded-br-md bg-gradient-to-b from-[#A9DBFB] to-[#5BB4F0] text-[#0A2334]"
            : "rounded-bl-md border border-white/15 bg-white/10 text-[#F5F9FC]"
        )}
      >
        {m.broadcast ? (
          <span className="mb-1 inline-flex items-center gap-1 rounded-full border border-[#8CCBF5]/30 bg-[#2696E4]/20 px-2 py-0.5 text-[10px] font-semibold text-[#BFE3FB]">
            <Megaphone className="h-3 w-3" aria-hidden="true" /> {t("Message à toute la flotte")}
          </span>
        ) : null}
        <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>
        <div className={cn("mt-1 flex items-center justify-end gap-1 text-[10px]", mine ? "text-[#0A2334]/70" : "text-white/50")}>
          <span>{messageTime(m.createdAt)}</span>
          {mine ? (
            m.readAt ? (
              <span className="inline-flex items-center gap-0.5">
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" /> {t("Lu")}
              </span>
            ) : (
              <Check className="h-3.5 w-3.5" aria-label={t("Envoyé")} />
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
