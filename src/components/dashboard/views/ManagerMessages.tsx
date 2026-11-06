"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, CheckCheck, Loader2, Megaphone, MessageSquare, Search, Send, UserCircle } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  broadcastFleetMessage,
  fetchDriverMessages,
  fetchFleets,
  fetchMessageConversations,
  sendMessageToDriver,
} from "@/lib/api/manager";
import { formatRelativeTime } from "@/lib/api/mappers/manager";
import type { DriverMessage, MessageConversation } from "@/lib/api/types/manager";
import { useLang } from "@/lib/i18n";
import {
  MESSAGES_REFRESH_MS,
  MESSAGE_MAX_LENGTH,
  groupMessagesByDay,
  messageDayLabel,
  messageTime,
  nameInitials,
  normalizeSearch,
  useClearMessageNotifications,
  useMessageComposer,
} from "@/lib/messages";
import { useAutoRefresh } from "@/lib/trips/useAutoRefresh";
import { cn } from "@/lib/utils";
import { useFleetScope } from "@/lib/fleets/scope";

/** Messagerie du gestionnaire : conversations avec les chauffeurs de ses flottes et fil sélectionné. */
export function ManagerMessages() {
  const { t } = useLang();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = params.get("driver");
  const [search, setSearch] = useState("");
  const [broadcastOpen, setBroadcastOpen] = useState(false);

  const conversations = useApiQuery(fetchMessageConversations, []);
  const { fleetId: scopeFleet } = useFleetScope();
  const thread = useApiQuery(
    () => (selected ? fetchDriverMessages(selected) : Promise.resolve([] as DriverMessage[])),
    [selected]
  );
  const refreshNotifications = useClearMessageNotifications(selected);

  const refetchConversations = conversations.refetch;
  const refetchThread = thread.refetch;
  // Le fil d'abord (il marque les messages lus), puis la liste (compteurs à jour).
  const refreshAll = useCallback(async () => {
    if (selected) await refetchThread();
    await refetchConversations();
  }, [selected, refetchThread, refetchConversations]);

  useAutoRefresh(() => {
    void refreshAll();
    if (selected) refreshNotifications();
  }, true, MESSAGES_REFRESH_MS);

  const list = useMemo(() => {
    const q = normalizeSearch(search.trim());
    const all = (conversations.data ?? []).filter((c) => !scopeFleet || c.fleetId === scopeFleet);
    if (!q) return all;
    return all.filter((c) => normalizeSearch(c.driverName).includes(q) || normalizeSearch(c.fleetName).includes(q));
  }, [conversations.data, search, scopeFleet]);

  const current = (conversations.data ?? []).find((c) => c.driverId === selected) ?? null;
  const totalUnread = (conversations.data ?? []).reduce((sum, c) => sum + (c.driverId === selected ? 0 : c.unread), 0);

  function open(driverId: string | null) {
    router.replace(driverId ? `${pathname}?driver=${encodeURIComponent(driverId)}` : pathname, { scroll: false });
  }

  return (
    <div>
      <PageHeader
        title="Messages"
        description={
          totalUnread > 0
            ? `${totalUnread} ${t("message(s) non lu(s)")}`
            : "Échangez avec les chauffeurs de vos flottes : chaque message les notifie."
        }
      >
        <Button size="sm" onClick={() => setBroadcastOpen(true)}>
          <Megaphone className="h-4 w-4" /> {t("Message à toute la flotte")}
        </Button>
      </PageHeader>

      <div className="flex h-[calc(100dvh-17rem)] min-h-[28rem] overflow-hidden rounded-2xl border border-border/60 bg-card shadow-dashboard lg:h-[calc(100dvh-15rem)]">
        {/* Liste des conversations */}
        <aside className={cn("min-w-0 flex-col border-border/60 md:flex md:w-80 md:border-r lg:w-96", selected ? "hidden" : "flex w-full")}>
          <div className="border-b border-border/60 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("Rechercher un chauffeur ou une flotte")}
                aria-label={t("Rechercher un chauffeur ou une flotte")}
                className="h-10 pl-9"
              />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <DataGate loading={conversations.loading} error={conversations.error}>
              {list.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                  {search.trim() ? t("Aucun chauffeur ne correspond à la recherche.") : t("Aucun chauffeur dans vos flottes.")}
                </p>
              ) : (
                <ul className="divide-y divide-border/60">
                  {list.map((c) => (
                    <li key={c.driverId}>
                      <ConversationRow conversation={c} active={c.driverId === selected} onOpen={() => open(c.driverId)} />
                    </li>
                  ))}
                </ul>
              )}
            </DataGate>
          </div>
        </aside>

        {/* Fil sélectionné */}
        <section className={cn("min-w-0 flex-1 flex-col", selected ? "flex" : "hidden md:flex")}>
          {selected ? (
            <>
              <header className="flex items-center gap-3 border-b border-border/60 px-3 py-3 sm:px-4">
                <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 md:hidden" onClick={() => open(null)} aria-label={t("Retour aux conversations")}>
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <Avatar name={current?.driverName ?? driverNameFrom(thread.data)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">{current?.driverName ?? driverNameFrom(thread.data) ?? t("Chauffeur")}</p>
                  {current?.fleetName ? <p className="truncate text-xs text-muted-foreground">{current.fleetName}</p> : null}
                </div>
                <Button asChild variant="outline" size="sm" className="shrink-0">
                  <Link href={`/dashboard/manager/drivers/${selected}`}>
                    <UserCircle className="h-4 w-4" /> <span className="hidden sm:inline">{t("Voir le profil")}</span>
                  </Link>
                </Button>
              </header>
              <ThreadMessages messages={thread.data ?? []} loading={thread.loading} error={thread.error} threadKey={selected} />
              <ManagerComposer key={selected} driverId={selected} onSent={() => void refreshAll()} />
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <MessageSquare className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="font-display text-base font-semibold text-foreground">{t("Sélectionnez une conversation")}</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                {t("Choisissez un chauffeur dans la liste pour lire ses messages et lui répondre.")}
              </p>
            </div>
          )}
        </section>
      </div>

      <BroadcastDialog open={broadcastOpen} onOpenChange={setBroadcastOpen} onSent={() => void refreshAll()} />
    </div>
  );
}

function driverNameFrom(messages: DriverMessage[] | null) {
  return (messages ?? []).find((m) => m.fromDriver)?.senderName ?? null;
}

function Avatar({ name, className }: { name: string | null | undefined; className?: string }) {
  return (
    <span
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary",
        className
      )}
      aria-hidden="true"
    >
      {nameInitials(name)}
    </span>
  );
}

function ConversationRow({
  conversation: c,
  active,
  onOpen,
}: {
  conversation: MessageConversation;
  active: boolean;
  onOpen: () => void;
}) {
  const { t } = useLang();
  const unread = active ? 0 : c.unread;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-muted/60",
        active && "bg-primary/[0.07] hover:bg-primary/10"
      )}
    >
      <Avatar name={c.driverName} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={cn("truncate text-sm text-foreground", unread > 0 ? "font-bold" : "font-semibold")}>
            {c.driverName ?? t("Chauffeur")}
          </p>
          {c.lastAt ? <span className="shrink-0 text-[11px] text-muted-foreground">{formatRelativeTime(c.lastAt)}</span> : null}
        </div>
        {c.fleetName ? <p className="truncate text-xs text-muted-foreground">{c.fleetName}</p> : null}
        <div className="mt-1 flex items-center gap-2">
          <p className={cn("min-w-0 flex-1 truncate text-sm", unread > 0 ? "font-medium text-foreground" : "text-muted-foreground")}>
            {c.lastMessage ? (
              <>
                {!c.lastFromDriver ? <span className="text-muted-foreground">{t("Vous")} : </span> : null}
                {c.lastMessage}
              </>
            ) : (
              <span className="italic">{t("Aucun message")}</span>
            )}
          </p>
          {unread > 0 ? (
            <span className="flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
}

function ThreadMessages({
  messages,
  loading,
  error,
  threadKey,
}: {
  messages: DriverMessage[];
  loading: boolean;
  error: string | null;
  threadKey: string;
}) {
  const { t } = useLang();
  const scrollRef = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => groupMessagesByDay(messages), [messages]);

  // Nouveau fil ou nouveau message : on descend au plus récent.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [threadKey, messages.length]);

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto bg-muted/30 px-3 py-4 sm:px-5">
      <DataGate loading={loading} error={error}>
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 py-10 text-center">
            <MessageSquare className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">{t("Aucun message pour l'instant. Écrivez le premier.")}</p>
          </div>
        ) : (
          <div className="space-y-5">
            {groups.map((g) => (
              <div key={g.key} className="space-y-2">
                <div className="flex justify-center">
                  <span className="rounded-full bg-card px-3 py-1 text-[11px] font-medium capitalize text-muted-foreground shadow-sm">
                    {messageDayLabel(g.first, t)}
                  </span>
                </div>
                {g.items.map((m) => (
                  <Bubble key={m.id} message={m} />
                ))}
              </div>
            ))}
          </div>
        )}
      </DataGate>
    </div>
  );
}

function Bubble({ message: m }: { message: DriverMessage }) {
  const { t } = useLang();
  const mine = !m.fromDriver;
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 shadow-sm sm:max-w-[70%]",
          mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border border-border/60 bg-card text-foreground"
        )}
      >
        {m.broadcast ? (
          <span
            className={cn(
              "mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
              mine ? "bg-white/20 text-primary-foreground" : "bg-primary/10 text-primary"
            )}
          >
            <Megaphone className="h-3 w-3" aria-hidden="true" /> {t("Message à toute la flotte")}
          </span>
        ) : null}
        <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>
        <div className={cn("mt-1 flex items-center justify-end gap-1 text-[10px]", mine ? "text-primary-foreground/75" : "text-muted-foreground")}>
          <span>{messageTime(m.createdAt)}</span>
          {mine ? (
            m.readAt ? (
              <span className="inline-flex items-center gap-0.5" title={t("Lu")}>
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

function ManagerComposer({ driverId, onSent }: { driverId: string; onSent: () => void }) {
  const { t } = useLang();
  const send = useCallback((body: string) => sendMessageToDriver(driverId, body), [driverId]);
  const composer = useMessageComposer(send, onSent);
  return (
    <form
      className="border-t border-border/60 p-3 sm:p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void composer.submit();
      }}
    >
      {composer.error ? <p className="mb-2 text-sm text-destructive" role="alert">{t(composer.error)}</p> : null}
      {composer.queued ? (
        <p className="mb-2 text-sm text-warning" role="status">{t("Hors ligne : le message partira au retour du réseau.")}</p>
      ) : null}
      <div className="flex items-end gap-2">
        <Textarea
          value={composer.text}
          onChange={(e) => composer.setText(e.target.value)}
          onKeyDown={composer.onKeyDown}
          maxLength={MESSAGE_MAX_LENGTH}
          rows={2}
          placeholder={t("Écrire un message…")}
          aria-label={t("Votre message")}
          className="max-h-40 min-h-[44px] resize-none"
        />
        <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={!composer.canSend} aria-label={t("Envoyer")}>
          {composer.sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="hidden sm:inline">{t("Entrée pour envoyer, Maj+Entrée pour aller à la ligne")}</span>
        <span className={cn("ml-auto tabular-nums", composer.text.length >= MESSAGE_MAX_LENGTH && "text-destructive")}>
          {composer.text.length} / {MESSAGE_MAX_LENGTH}
        </span>
      </div>
    </form>
  );
}

function BroadcastDialog({
  open,
  onOpenChange,
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent: () => void;
}) {
  const { t } = useLang();
  const fleets = useApiQuery(fetchFleets, []);
  const [fleetId, setFleetId] = useState("");
  const [recipients, setRecipients] = useState<number | null>(null);
  const fleetList = fleets.data ?? [];
  const chosen = fleetId || fleetList[0]?.id || "";

  const send = useCallback(async (body: string) => {
    const result = await broadcastFleetMessage(chosen, body);
    setRecipients(typeof result?.recipients === "number" ? result.recipients : null);
    return result;
  }, [chosen]);
  const composer = useMessageComposer(send, onSent);
  const done = recipients !== null || composer.queued;

  function close(next: boolean) {
    onOpenChange(next);
    if (!next) {
      setRecipients(null);
      composer.reset();
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Message à toute la flotte")}</DialogTitle>
          <DialogDescription>{t("Le message est envoyé à chaque chauffeur actif de la flotte choisie.")}</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
              <CheckCheck className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="font-semibold text-foreground">
              {recipients !== null
                ? `${t("Message envoyé à")} ${recipients} ${t("chauffeur(s)")}.`
                : t("Hors ligne : le message partira au retour du réseau.")}
            </p>
            {recipients === 0 ? <p className="text-sm text-muted-foreground">{t("Aucun chauffeur actif dans cette flotte.")}</p> : null}
          </div>
        ) : (
          <form
            id="broadcast-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void composer.submit();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="broadcast-fleet">{t("Flotte")}</Label>
              <select
                id="broadcast-fleet"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                value={chosen}
                onChange={(e) => setFleetId(e.target.value)}
                disabled={fleetList.length === 0}
              >
                {fleetList.length === 0 ? <option value="">{fleets.loading ? t("Chargement…") : t("Aucune flotte")}</option> : null}
                {fleetList.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="broadcast-body">{t("Message")}</Label>
              <Textarea
                id="broadcast-body"
                value={composer.text}
                onChange={(e) => composer.setText(e.target.value)}
                maxLength={MESSAGE_MAX_LENGTH}
                rows={5}
                placeholder={t("Consigne, information ou rappel pour tous les chauffeurs…")}
              />
              <p className="text-right text-[11px] tabular-nums text-muted-foreground">
                {composer.text.length} / {MESSAGE_MAX_LENGTH}
              </p>
            </div>
            {composer.error ? <p className="text-sm text-destructive" role="alert">{t(composer.error)}</p> : null}
          </form>
        )}
        <DialogFooter>
          {done ? (
            <Button onClick={() => close(false)}>{t("Fermer")}</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => close(false)}>{t("Annuler")}</Button>
              <Button type="submit" form="broadcast-form" disabled={!composer.canSend || !chosen}>
                {composer.sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {t("Envoyer")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
