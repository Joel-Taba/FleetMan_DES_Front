"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Building2,
  CalendarPlus,
  CreditCard,
  Gauge,
  History,
  Pause,
  Play,
  ReceiptText,
  Repeat,
} from "lucide-react";
import { DataGate } from "../DataGate";
import { InfoRow, ProgressMeter, SectionCard } from "../DashboardKit";
import { CompanyStateBadge, OrdersTable, ReasonDialog, formatDate, formatDateTimeShort } from "../BillingWidgets";
import { formatAmount } from "../OverviewWidgets";
import { PlanCyclePicker, defaultPlanId } from "../PlanCyclePicker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchSubscriptionPlans } from "@/lib/api/admin";
import {
  changeCompanyPlan,
  extendCompanySubscription,
  fetchBillingCompany,
  reactivateCompany,
  remindCompany,
  suspendCompany,
} from "@/lib/api/billing";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import type { BillingCycle } from "@/lib/subscription";

function usageTone(current: number, max: number) {
  if (max <= 0) return "default" as const;
  if (current > max) return "destructive" as const;
  return current / max >= 0.8 ? ("warning" as const) : ("default" as const);
}

export function BillingCompanyDetail({ id }: { id: string }) {
  const { t } = useLang();
  const { data, loading, error, refetch } = useApiQuery(() => fetchBillingCompany(id), [id]);
  const { data: plans } = useApiQuery(fetchSubscriptionPlans, []);
  const [dialog, setDialog] = useState<"plan" | "extend" | "suspend" | "reactivate" | null>(null);
  const [planId, setPlanId] = useState("");
  const [cycle, setCycle] = useState<BillingCycle>("MONTHLY");
  const [days, setDays] = useState("30");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const company = data?.company;

  function openPlan() {
    setPlanId(defaultPlanId(plans ?? [], company?.planId));
    setCycle(company?.billingCycle ?? "MONTHLY");
    setReason("");
    setFormError(null);
    setDialog("plan");
  }

  function openExtend() {
    setDays("30");
    setReason("");
    setFormError(null);
    setDialog("extend");
  }

  async function submit(action: () => Promise<unknown>) {
    setSaving(true);
    setFormError(null);
    try {
      await action();
      setDialog(null);
      void refetch();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : t("L'opération a échoué."));
    } finally {
      setSaving(false);
    }
  }

  async function remind() {
    setNotice(null);
    try {
      await remindCompany(id);
      setNotice({ ok: true, text: t("Relance envoyée à l'administrateur.") });
      void refetch();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : t("L'opération a échoué.") });
    }
  }

  return (
    <div>
      <Link href="/dashboard/super-admin/companies" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" />
        {t("Entreprises clientes")}
      </Link>
      <DataGate loading={loading} error={error}>
        {data && company && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-dashboard lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Building2 className="h-7 w-7" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="truncate font-display text-xl font-bold">{company.name}</h1>
                    <CompanyStateBadge state={company.state} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {[company.adminName, company.email, company.phone].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>
              {company.state !== "PENDING" && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" className="gap-1.5" onClick={openPlan}>
                    <Repeat className="h-4 w-4" />
                    {t("Changer de plan")}
                  </Button>
                  {company.subscriptionEnd && (
                    <>
                      <Button variant="secondary" size="sm" className="gap-1.5" onClick={openExtend}>
                        <CalendarPlus className="h-4 w-4" />
                        {t("Prolonger")}
                      </Button>
                      <Button variant="secondary" size="sm" className="gap-1.5" onClick={() => void remind()}>
                        <Bell className="h-4 w-4" />
                        {t("Relancer")}
                      </Button>
                    </>
                  )}
                  {company.state === "SUSPENDED" ? (
                    <Button size="sm" className="gap-1.5" onClick={() => setDialog("reactivate")}>
                      <Play className="h-4 w-4" />
                      {t("Réactiver")}
                    </Button>
                  ) : (
                    <Button variant="destructive" size="sm" className="gap-1.5" onClick={() => setDialog("suspend")}>
                      <Pause className="h-4 w-4" />
                      {t("Suspendre")}
                    </Button>
                  )}
                </div>
              )}
            </div>
            {notice && (
              <p role="status" className={notice.ok ? "text-sm text-success" : "text-sm text-destructive"}>{notice.text}</p>
            )}
            {company.state === "PENDING" && (
              <p className="rounded-xl border border-border/60 bg-muted/40 px-4 py-3 text-sm">
                {t("Cette entreprise est encore une demande.")}{" "}
                <Link href={`/dashboard/super-admin/subscriptions/${company.id}`} className="font-medium text-primary hover:underline">
                  {t("Examiner la demande")}
                </Link>
              </p>
            )}
            {company.suspensionReason && (
              <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
                <span className="font-medium">{t("Motif de la suspension :")}</span> {company.suspensionReason}
                <span className="text-muted-foreground"> · {formatDate(company.suspendedAt)}</span>
              </p>
            )}

            <div className="grid gap-6 lg:grid-cols-3">
              <SectionCard title={t("Abonnement")} icon={CreditCard}>
                <dl className="grid grid-cols-2 gap-4">
                  <InfoRow label={t("Plan")} value={company.planName} />
                  <InfoRow label={t("Facturation")} value={company.billingCycle ? codeLabel(company.billingCycle, "billingCycle") : t("Sans échéance")} />
                  <InfoRow label={t("Début")} value={formatDate(company.subscriptionStart)} />
                  <InfoRow label={t("Échéance")} value={company.subscriptionEnd ? formatDate(company.subscriptionEnd) : t("Sans échéance")} />
                  <InfoRow label={t("Revenu mensuel")} value={formatAmount(company.monthlyRevenue)} />
                  <InfoRow label={t("Période de grâce")} value={`${company.graceDays} ${t("jours")}`} />
                </dl>
              </SectionCard>
              <SectionCard title={t("Usage")} icon={Gauge}>
                <div className="space-y-4">
                  {[
                    { label: t("Flottes"), current: company.fleets, max: company.maxFleets },
                    { label: t("Véhicules"), current: company.vehicles, max: company.maxVehicles },
                    { label: t("Conducteurs"), current: company.drivers, max: company.maxDrivers },
                  ].map((u) => (
                    <ProgressMeter
                      key={u.label}
                      label={u.label}
                      value={u.current}
                      max={u.max > 0 ? u.max : Math.max(u.current, 1)}
                      display={u.max > 0 ? `${u.current} / ${u.max}` : `${u.current} / ${t("Illimité")}`}
                      tone={usageTone(u.current, u.max)}
                    />
                  ))}
                  <p className="text-sm text-muted-foreground">{company.managers} {t("gestionnaire(s)")}</p>
                </div>
              </SectionCard>
              <SectionCard title={t("Entreprise")} icon={Building2}>
                <dl className="grid grid-cols-2 gap-4">
                  <InfoRow label={t("Raison sociale")} value={data.legalName} />
                  <InfoRow label={t("Forme juridique")} value={data.legalForm ? codeLabel(data.legalForm, "legalForm") : null} />
                  <InfoRow label={t("Numéro RCCM")} value={data.registrationNumber} />
                  <InfoRow label={t("Numéro NIU")} value={data.taxId} />
                  <InfoRow label={t("Ville")} value={company.city} />
                  <InfoRow label={t("Téléphone")} value={data.companyPhone} />
                </dl>
              </SectionCard>
            </div>

            <SectionCard title={t("Commandes")} icon={ReceiptText} flush>
              {data.orders.length === 0 ? (
                <p className="px-5 pb-4 text-sm text-muted-foreground">{t("Aucune commande.")}</p>
              ) : (
                <OrdersTable orders={data.orders} onChanged={() => void refetch()} />
              )}
            </SectionCard>

            <SectionCard title={t("Journal de l'abonnement")} icon={History} flush>
              {data.events.length === 0 ? (
                <p className="px-5 pb-4 text-sm text-muted-foreground">{t("Aucun événement enregistré.")}</p>
              ) : (
                <ol className="divide-y divide-border/60">
                  {data.events.map((e) => (
                    <li key={e.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-baseline sm:gap-4">
                      <time className="shrink-0 text-xs tabular-nums text-muted-foreground sm:w-44">{formatDateTimeShort(e.at)}</time>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {codeLabel(e.type, "subscriptionEvent")}
                          {e.planName ? ` · ${e.planName}` : ""}
                          {e.amount ? ` · ${formatAmount(e.amount)}` : ""}
                          {e.periodEnd ? ` · ${t("jusqu'au")} ${formatDate(e.periodEnd)}` : ""}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {[e.reason, e.reference, e.actorName ?? t("Automatique")].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </SectionCard>
          </div>
        )}
      </DataGate>

      <Dialog open={dialog === "plan"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Changer de plan")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Le plan s'applique sans paiement et la période repart d'aujourd'hui. Les commandes en attente sont annulées.")}
          </p>
          <PlanCyclePicker plans={plans ?? []} planId={planId} cycle={cycle} onPlanChange={setPlanId} onCycleChange={setCycle} />
          <div className="space-y-1.5">
            <Label htmlFor="plan-reason">{t("Motif")} *</Label>
            <Textarea id="plan-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          {formError && <p className="text-sm text-destructive">{formError}</p>}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDialog(null)}>{t("Annuler")}</Button>
            <Button disabled={saving || !planId || !reason.trim()} onClick={() => void submit(() => changeCompanyPlan(id, planId, cycle, reason.trim()))}>
              {saving ? t("Enregistrement…") : t("Appliquer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "extend"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Prolonger l'abonnement")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="extend-days">{t("Nombre de jours")} *</Label>
            <Input id="extend-days" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="extend-reason">{t("Motif")} *</Label>
            <Textarea id="extend-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          {formError && <p className="text-sm text-destructive">{formError}</p>}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDialog(null)}>{t("Annuler")}</Button>
            <Button disabled={saving || !reason.trim() || !Number(days)} onClick={() => void submit(() => extendCompanySubscription(id, Number(days), reason.trim()))}>
              {saving ? t("Enregistrement…") : t("Prolonger")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReasonDialog
        open={dialog === "suspend"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("Suspendre l'abonnement")}
        description={t("L'administrateur et ses gestionnaires gardent la connexion, mais les fonctions de gestion sont bloquées.")}
        confirmLabel={t("Suspendre")}
        destructive
        onConfirm={async (r) => {
          await suspendCompany(id, r);
          void refetch();
        }}
      />
      <ReasonDialog
        open={dialog === "reactivate"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("Lever la suspension")}
        description={t("Si l'échéance est dépassée, l'abonnement reste expiré jusqu'au renouvellement.")}
        confirmLabel={t("Réactiver")}
        onConfirm={async (r) => {
          await reactivateCompany(id, r);
          void refetch();
        }}
      />
    </div>
  );
}
