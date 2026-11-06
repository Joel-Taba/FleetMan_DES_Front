"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Copy,
  KeyRound,
  Mail,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  UserCheck,
  UserPlus,
  X,
  IdCard,
} from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { SectionCard } from "../DashboardKit";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApiQuery } from "@/hooks/use-api-query";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";
import {
  approveDriverRegistration,
  fetchDriverRegistrations,
  fetchFleetRegistrationCodes,
  regenerateFleetRegistrationCode,
  regenerateRegistrationCode,
  rejectDriverRegistration,
  sendRegistrationCode,
  type CodeDelivery,
  type DriverRegistration,
  type FleetRegistrationCode,
} from "@/lib/api/manager";
import { formatDateTime } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { useFleetScope } from "@/lib/fleets/scope";
import { FleetScopeNotice } from "../FleetScopeSwitcher";

type Tab = "pending" | "code" | "onboarding" | "history";

function tabOf(r: DriverRegistration): Tab {
  if (r.status === "PENDING") return "pending";
  if (r.status === "APPROVED" || r.status === "ACTIVATING") return "code";
  if (r.status === "ACTIVATED" && r.onboardingCompleted === false) return "onboarding";
  return "history";
}

function channelLabel(channel: string, t: (s: string) => string) {
  return channel === "EMAIL" ? t("e-mail") : t("SMS");
}

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      window.setTimeout(() => setCopied((c) => (c === value ? null : c)), 1800);
    } catch {
      setCopied(null);
    }
  }
  return { copied, copy };
}

function FleetCodes() {
  const { t } = useLang();
  const codes = useApiQuery(fetchFleetRegistrationCodes, []);
  const { fleetId: scopeFleet } = useFleetScope();
  const shownCodes = (codes.data ?? []).filter((c) => !scopeFleet || c.fleetId === scopeFleet);
  const { copied, copy } = useCopy();
  const [confirm, setConfirm] = useState<FleetRegistrationCode | null>(null);
  const [busy, setBusy] = useState(false);

  async function regenerate() {
    if (!confirm) return;
    setBusy(true);
    try {
      await regenerateFleetRegistrationCode(confirm.fleetId);
      setConfirm(null);
      codes.refetch();
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard
      title={t("Codes d'inscription de vos flottes")}
      description={t("Communiquez ce code au futur chauffeur : il le saisit dans l'application FleetMan Chauffeur pour envoyer sa demande.")}
      icon={KeyRound}
    >
      <DataGate loading={codes.loading} error={codes.error} empty={shownCodes.length === 0}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shownCodes.map((c) => (
            <div key={c.fleetId} className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/30 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-xs text-muted-foreground">{c.fleetName}</p>
                <p className="font-mono text-xl font-bold tracking-[0.2em]">{c.code}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" aria-label={t("Copier")} title={t("Copier")} onClick={() => void copy(c.code)}>
                  {copied === c.code ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
                </Button>
                <Button size="icon" variant="ghost" aria-label={t("Changer le code")} title={t("Changer le code")} onClick={() => setConfirm(c)}>
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </DataGate>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t("Changer le code d'inscription ?")}
        description={t("L'ancien code ne permettra plus d'envoyer de demande. Les demandes déjà reçues ne sont pas affectées.")}
        confirmLabel={t("Changer le code")}
        loading={busy}
        onConfirm={regenerate}
      />
    </SectionCard>
  );
}

function RegistrationCard({
  r,
  onChanged,
  onReject,
}: {
  r: DriverRegistration;
  onChanged: () => void;
  onReject: (r: DriverRegistration) => void;
}) {
  const { t } = useLang();
  const { copied, copy } = useCopy();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<CodeDelivery[] | null>(null);

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await action();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setBusy(null);
    }
  }

  const unusable = r.codeExpired || r.codeLocked;
  const name = `${r.firstName} ${r.lastName}`;

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 font-semibold text-primary">
            {(r.firstName[0] ?? "").toUpperCase()}
            {(r.lastName[0] ?? "").toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold">{name}</p>
            <p className="text-xs text-muted-foreground">
              {r.fleetName} · {t("Demande du")} {formatDateTime(r.createdAt)}
            </p>
          </div>
        </div>
        {r.status === "PENDING" && <Badge variant="warning">{t("En attente")}</Badge>}
        {r.status === "APPROVED" && (unusable ? <Badge variant="destructive">{t("Code inutilisable")}</Badge> : <Badge>{t("Acceptée")}</Badge>)}
        {r.status === "ACTIVATING" && <Badge>{t("Activation en cours")}</Badge>}
        {r.status === "ACTIVATED" && (r.onboardingCompleted
          ? <Badge variant="success">{t("Inscription terminée")}</Badge>
          : <Badge variant="muted">{t("Profil en cours")}</Badge>)}
        {r.status === "REJECTED" && <Badge variant="destructive">{t("Refusée")}</Badge>}
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1">
          <IdCard className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="font-mono text-xs">{r.licenceNumber}</span>
        </span>
        {r.phone && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1">
            <Phone className="h-3.5 w-3.5 text-muted-foreground" /> {r.phone}
          </span>
        )}
        {r.email && (
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-3 py-1">
            <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> <span className="truncate">{r.email}</span>
          </span>
        )}
      </div>

      {r.status === "APPROVED" && r.activationCode && (
        <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">{t("Code d'activation")}</p>
              <p className={`font-mono text-2xl font-bold tracking-[0.25em] ${unusable ? "text-muted-foreground line-through" : ""}`}>
                {r.activationCode}
              </p>
            </div>
            <Button size="sm" variant="outline" className="gap-2" onClick={() => void copy(r.activationCode ?? "")}>
              {copied === r.activationCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {t("Copier")}
            </Button>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            {r.codeExpired
              ? t("Code expiré : générez-en un nouveau.")
              : r.codeLocked
                ? t("Trop d'essais avec ce code : générez-en un nouveau.")
                : `${t("Valable jusqu'au")} ${formatDateTime(r.codeExpiresAt)}`}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {r.codeSentAt
              ? `${t("Envoyé le")} ${formatDateTime(r.codeSentAt)} (${(r.codeSentChannels ?? "").split(",").filter(Boolean).map((c) => channelLabel(c, t)).join(", ")})`
              : t("Pas encore envoyé. Vous pouvez aussi le remettre en main propre.")}
          </p>
          {deliveries && (
            <ul className="mt-3 space-y-1 text-sm">
              {deliveries.map((d) => (
                <li key={d.channel} className={d.delivered ? "text-success" : "text-warning"}>
                  {d.delivered
                    ? `${t("Code envoyé par")} ${channelLabel(d.channel, t)} (${d.destination}).`
                    : `${t("Envoi par")} ${channelLabel(d.channel, t)} ${t("impossible pour le moment (service non configuré). Remettez le code en main propre.")}`}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {r.status === "REJECTED" && r.rejectionReason && (
        <p className="mt-4 text-sm text-muted-foreground">{t("Motif")} : {r.rejectionReason}</p>
      )}
      {r.status === "ACTIVATED" && (
        <p className="mt-4 text-sm text-muted-foreground">
          {t("Compte activé le")} {formatDateTime(r.activatedAt)}.{" "}
          {r.onboardingCompleted
            ? t("Profil complété et pièces obligatoires déposées : contrôlez son dossier.")
            : t("Le chauffeur complète son profil et dépose ses pièces obligatoires.")}
        </p>
      )}

      {error && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-border/60 pt-4">
        {r.status === "PENDING" && (
          <>
            <Button size="sm" variant="outline" className="gap-2 text-destructive" disabled={!!busy} onClick={() => onReject(r)}>
              <X className="h-4 w-4" /> {t("Refuser")}
            </Button>
            <Button size="sm" className="gap-2" disabled={!!busy} onClick={() => void run("approve", () => approveDriverRegistration(r.id))}>
              <UserCheck className="h-4 w-4" /> {busy === "approve" ? t("Patientez…") : t("Accepter")}
            </Button>
          </>
        )}
        {r.status === "APPROVED" && (
          <>
            <Button size="sm" variant="ghost" className="gap-2 text-destructive" disabled={!!busy} onClick={() => onReject(r)}>
              <X className="h-4 w-4" /> {t("Refuser")}
            </Button>
            <Button
              size="sm"
              variant={unusable ? "default" : "outline"}
              className="gap-2"
              disabled={!!busy}
              onClick={() => void run("regen", async () => {
                setDeliveries(null);
                await regenerateRegistrationCode(r.id);
              })}
            >
              <RefreshCw className="h-4 w-4" /> {t("Nouveau code")}
            </Button>
            {!unusable && (
              <Button
                size="sm"
                className="gap-2"
                disabled={!!busy}
                onClick={() => void run("send", async () => {
                  const res = await sendRegistrationCode(r.id);
                  setDeliveries(res.deliveries);
                })}
              >
                <Send className="h-4 w-4" /> {busy === "send" ? t("Envoi…") : t("Envoyer le code")}
              </Button>
            )}
          </>
        )}
        {r.status === "ACTIVATED" && r.driverUserId && (
          <Button size="sm" variant="outline" asChild>
            <Link href={`/dashboard/manager/drivers/${r.driverUserId}`}>{t("Voir la fiche")}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

export function DriverRegistrations() {
  const { t } = useLang();
  const list = useApiQuery(fetchDriverRegistrations, []);
  const { fleetId: scopeFleet } = useFleetScope();
  useRefetchOnFocus(list.refetch);
  const [tab, setTab] = useState<Tab>("pending");
  const [rejecting, setRejecting] = useState<DriverRegistration | null>(null);
  const [reason, setReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [rejectBusy, setRejectBusy] = useState(false);

  const all = (list.data ?? []).filter((r) => !scopeFleet || r.fleetId === scopeFleet);
  const byTab = (k: Tab) => all.filter((r) => tabOf(r) === k);
  const tabs: { key: Tab; label: string }[] = [
    { key: "pending", label: t("En attente") },
    { key: "code", label: t("Code à remettre") },
    { key: "onboarding", label: t("Profil en cours") },
    { key: "history", label: t("Historique") },
  ];
  const empty: Record<Tab, string> = {
    pending: t("Aucune demande en attente."),
    code: t("Aucun code à remettre."),
    onboarding: t("Aucun chauffeur en train de compléter son profil."),
    history: t("Aucune demande traitée récemment."),
  };

  async function confirmReject() {
    if (!rejecting) return;
    if (!reason.trim()) {
      setRejectError(t("Indiquez le motif du refus."));
      return;
    }
    setRejectBusy(true);
    setRejectError(null);
    try {
      await rejectDriverRegistration(rejecting.id, reason.trim());
      setRejecting(null);
      setReason("");
      list.refetch();
    } catch (err) {
      setRejectError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setRejectBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Inscriptions des chauffeurs")}
        description={t("Les nouveaux chauffeurs s'inscrivent depuis l'application mobile. Acceptez ou refusez leur demande, puis transmettez-leur le code d'activation.")}
      />
      <FleetScopeNotice />

      <FleetCodes />

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="flex-wrap">
          {tabs.map(({ key, label }) => (
            <TabsTrigger key={key} value={key} className="gap-2">
              {label}
              {byTab(key).length > 0 && (
                <span className="rounded-full bg-primary/15 px-2 text-xs font-semibold text-primary">{byTab(key).length}</span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map(({ key }) => (
          <TabsContent key={key} value={key}>
            <DataGate loading={list.loading} error={list.error} empty={false}>
              {byTab(key).length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                  <UserPlus className="h-6 w-6" />
                  {empty[key]}
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {byTab(key).map((r) => (
                    <RegistrationCard key={r.id} r={r} onChanged={() => list.refetch()} onReject={(x) => { setRejecting(x); setReason(""); setRejectError(null); }} />
                  ))}
                </div>
              )}
            </DataGate>
          </TabsContent>
        ))}
      </Tabs>

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Refuser la demande")}</DialogTitle>
            <DialogDescription>
              {rejecting ? `${rejecting.firstName} ${rejecting.lastName}. ` : ""}
              {t("Le code d'activation éventuel ne fonctionnera plus.")}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("Motif du refus")}
            rows={3}
            maxLength={500}
          />
          {rejectError && <p className="text-sm text-destructive">{rejectError}</p>}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setRejecting(null)} disabled={rejectBusy}>{t("Annuler")}</Button>
            <Button variant="destructive" onClick={() => void confirmReject()} disabled={rejectBusy}>{t("Refuser")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
