"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Check, X, Truck, Car, Users, Star, Info } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { GraceDaysCard } from "../GraceDaysCard";
import { DataGate } from "../DataGate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NumericInput } from "@/components/ui/numeric-input";
import { Label } from "@/components/ui/label";
import {
  fetchPlanFeatures,
  fetchSubscriptionPlans,
  type CreatePlanBody,
  type PlanFeatureItem,
  type SubscriptionPlan,
} from "@/lib/api/admin";
import { useAdminEntityList } from "@/lib/offline/hooks/useAdminEntityList";
import {
  createSubscriptionPlanOfflineAware,
  deactivateSubscriptionPlanOfflineAware,
  updateSubscriptionPlanOfflineAware,
} from "@/lib/offline/mutations/admin-mutations";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";
import { FEATURE_LABELS, PLAN_FEATURE_KEYS, type PlanFeatureKey } from "@/lib/plan-features";
import { parseDecimalInput, parseIntegerInput } from "@/lib/numeric-input";
import { ApiError } from "@/lib/api/mock-wrapper";
import {
  annualFreeMonths,
  formatAmount,
  isFreePlan,
  limitLabel,
  planValidationErrors,
} from "@/lib/subscription";
import { appLocale } from "@/lib/i18n-messages";

/** Fonctionnalités cochées par défaut pour un nouveau plan : le socle commun. */
const BASE_FEATURES: PlanFeatureKey[] = ["TRIPS", "DOCUMENTS", "SCHEDULES", "ASSIGNMENTS"];

function featuresFrom(enabledKeys: readonly string[]): PlanFeatureItem[] {
  return PLAN_FEATURE_KEYS.map((key) => ({ key, label: FEATURE_LABELS[key], enabled: enabledKeys.includes(key) }));
}

type LimitField = { value: string; unlimited: boolean };

const limitFrom = (n: number): LimitField =>
  !n || n >= 999 ? { value: "", unlimited: true } : { value: String(n), unlimited: false };

const limitValue = (f: LimitField) => (f.unlimited ? 0 : parseIntegerInput(f.value) ?? -1);

export function SubscriptionPlansPage() {
  const { t } = useLang();
  const { data: plans, loading, error, refetch } = useAdminEntityList({
    entityType: "subscriptionPlan",
    fetcher: fetchSubscriptionPlans,
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SubscriptionPlan | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isFree, setIsFree] = useState(false);
  const [monthlyInput, setMonthlyInput] = useState("");
  const [annualInput, setAnnualInput] = useState("");
  const [fleets, setFleets] = useState<LimitField>({ value: "1", unlimited: false });
  const [vehicles, setVehicles] = useState<LimitField>({ value: "5", unlimited: false });
  const [drivers, setDrivers] = useState<LimitField>({ value: "10", unlimited: false });
  const [sortOrder, setSortOrder] = useState("");
  const [recommended, setRecommended] = useState(false);
  const [planFeatures, setPlanFeatures] = useState<PlanFeatureItem[]>(featuresFrom(BASE_FEATURES));
  const [featuresLoading, setFeaturesLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Fonctionnalités du plan édité : celles renvoyées avec le plan, sinon l'API dédiée.
  useEffect(() => {
    if (!dialogOpen || !editing || editing.includedFeatures) return;
    setFeaturesLoading(true);
    fetchPlanFeatures(editing.id)
      .then((items) => setPlanFeatures(featuresFrom(items.filter((i) => i.enabled).map((i) => i.key))))
      .catch(() => undefined)
      .finally(() => setFeaturesLoading(false));
  }, [dialogOpen, editing]);

  const activePlans = useMemo(
    () =>
      (plans ?? [])
        .filter((p) => p.isActive)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.monthlyPrice - b.monthlyPrice),
    [plans]
  );
  const inactivePlans = (plans ?? []).filter((p) => !p.isActive);

  const monthly = isFree ? 0 : parseDecimalInput(monthlyInput) ?? 0;
  const annual = isFree || !annualInput.trim() ? null : parseDecimalInput(annualInput);
  const validationErrors = dialogOpen
    ? [
        ...(!isFree && parseDecimalInput(monthlyInput) == null
          ? [t("Le prix mensuel est obligatoire, sauf si le plan est gratuit.")]
          : []),
        ...planValidationErrors({
          name,
          maxFleets: limitValue(fleets),
          maxVehicles: limitValue(vehicles),
          maxDrivers: limitValue(drivers),
          monthlyPrice: monthly,
          annualPrice: annual,
        }),
      ]
    : [];
  const freeMonths = annualFreeMonths({ monthlyPrice: monthly, annualPrice: annual });

  function openCreate() {
    setEditing(null);
    setName("");
    setDescription("");
    setIsFree(false);
    setMonthlyInput("");
    setAnnualInput("");
    setFleets({ value: "1", unlimited: false });
    setVehicles({ value: "5", unlimited: false });
    setDrivers({ value: "10", unlimited: false });
    setSortOrder(String((activePlans.at(-1)?.sortOrder ?? activePlans.length) + 1));
    setRecommended(false);
    setPlanFeatures(featuresFrom(BASE_FEATURES));
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(plan: SubscriptionPlan) {
    setEditing(plan);
    setName(plan.name);
    setDescription(plan.description ?? "");
    setIsFree(isFreePlan(plan));
    setMonthlyInput(plan.monthlyPrice > 0 ? String(plan.monthlyPrice) : "");
    setAnnualInput(plan.annualPrice != null ? String(plan.annualPrice) : "");
    setFleets(limitFrom(plan.maxFleets));
    setVehicles(limitFrom(plan.maxVehicles));
    setDrivers(limitFrom(plan.maxDrivers));
    setSortOrder(String(plan.sortOrder ?? 0));
    setRecommended(!!plan.recommended);
    setPlanFeatures(featuresFrom(plan.includedFeatures ?? []));
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (validationErrors.length > 0) return;
    setFormError(null);
    setSubmitting(true);
    const payload: CreatePlanBody = {
      name: name.trim(),
      description: description.trim(),
      maxFleets: limitValue(fleets),
      maxVehicles: limitValue(vehicles),
      maxDrivers: limitValue(drivers),
      monthlyPrice: monthly,
      annualPrice: annual ?? undefined,
      currency: editing?.currency ?? "XAF",
      sortOrder: parseIntegerInput(sortOrder) ?? 0,
      recommended,
      technicalFeatures: planFeatures,
    };
    try {
      if (editing) {
        await updateSubscriptionPlanOfflineAware(editing.id, payload);
      } else {
        await createSubscriptionPlanOfflineAware(payload);
      }
      setDialogOpen(false);
      await refetch();
    } catch (err) {
      // L'écriture optimiste du cache local a déjà eu lieu : on resynchronise depuis le
      // serveur pour ne pas afficher des valeurs jamais enregistrées.
      setFormError(err instanceof ApiError ? err.message : t("Échec de l'enregistrement du plan."));
      await refetch();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeactivate(plan: SubscriptionPlan) {
    if (!confirm(t("Désactiver ce plan ? Les gestionnaires abonnés conservent leur accès jusqu'à renouvellement."))) return;
    try {
      await deactivateSubscriptionPlanOfflineAware(plan.id);
    } finally {
      await refetch();
    }
  }

  const limitInput = (label: string, field: LimitField, set: (f: LimitField) => void) => (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <NumericInput
        mode="integer"
        disabled={field.unlimited}
        placeholder={field.unlimited ? t("Illimité") : ""}
        value={field.unlimited ? "" : field.value}
        onValueChange={(value) => set({ ...field, value })}
      />
      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
        <Checkbox checked={field.unlimited} onCheckedChange={(c) => set({ value: field.value || "1", unlimited: c === true })} />
        {t("Illimité")}
      </label>
    </div>
  );

  return (
    <div>
      <PageHeader
        title={t("Plans Tarifaires")}
        description={t("Définissez les offres disponibles pour les entreprises clientes.")}
      >
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> {t("Créer un plan")}
        </Button>
      </PageHeader>

      <GraceDaysCard />

      <div className="mb-6 flex items-start gap-3 rounded-xl border bg-muted/30 p-4 text-sm text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p>
          {t("Les fonctionnalités cochées déterminent ce que le gestionnaire peut réellement utiliser. Les plans sont présentés dans l'ordre d'affichage ; la formule annuelle ne peut pas dépasser 12 mensualités.")}
        </p>
      </div>

      <DataGate loading={loading} error={error} empty={(plans ?? []).length === 0} emptyMessage={t("Aucun plan tarifaire créé.")}>
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {activePlans.map((plan) => {
            const free = isFreePlan(plan);
            const months = annualFreeMonths(plan);
            const included = plan.includedFeatures ?? [];
            return (
              <Card
                key={plan.id}
                className={cn(
                  "relative flex flex-col border-2 transition-all hover:-translate-y-1 hover:shadow-soft",
                  plan.recommended ? "border-primary" : free ? "border-success/40" : "border-border"
                )}
              >
                <div className="absolute right-4 top-4 flex gap-1">
                  {free && <Badge className="bg-success text-white">{t("Gratuit")}</Badge>}
                  {plan.recommended && (
                    <Badge className="bg-primary text-white">
                      <Star className="mr-1 h-3 w-3 fill-current" />
                      {t("Recommandé")}
                    </Badge>
                  )}
                </div>
                <CardHeader className="pb-2">
                  <CardTitle className="pr-24 font-display text-xl">{plan.name}</CardTitle>
                  {plan.description && <p className="text-sm text-muted-foreground">{plan.description}</p>}
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-4">
                  <div>
                    <span className="text-3xl font-bold">
                      {free ? t("Gratuit") : plan.monthlyPrice.toLocaleString(appLocale())}
                    </span>
                    {!free && <span className="ml-1 text-sm text-muted-foreground">{plan.currency}/{t("mois")}</span>}
                    {!free && plan.annualPrice != null && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t("ou")} {formatAmount(plan.annualPrice, plan.currency)}/{t("an")}
                        {months > 0 && (
                          <span className="ml-1 font-medium text-success">
                            ({months} {t(months > 1 ? "mois offerts" : "mois offert")})
                          </span>
                        )}
                      </p>
                    )}
                    {free && <p className="mt-1 text-xs text-muted-foreground">{t("Sans engagement ni date de fin")}</p>}
                  </div>

                  <div className="space-y-2 rounded-lg bg-muted/40 p-3 text-sm">
                    <div className="flex items-center gap-2">
                      <Truck className="h-4 w-4 text-muted-foreground" />
                      <span>{limitLabel(plan.maxFleets, "flotte", "flottes", "Flottes illimitées")}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Car className="h-4 w-4 text-muted-foreground" />
                      <span>{limitLabel(plan.maxVehicles, "véhicule", "véhicules", "Véhicules illimités")}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <span>{limitLabel(plan.maxDrivers, "conducteur", "conducteurs", "Conducteurs illimités")}</span>
                    </div>
                  </div>

                  <ul className="flex-1 space-y-1.5 text-sm">
                    {PLAN_FEATURE_KEYS.map((key) => {
                      const on = included.includes(key);
                      return (
                        <li key={key} className={cn("flex items-start gap-2", !on && "text-muted-foreground/60")}>
                          {on ? (
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                          ) : (
                            <X className="mt-0.5 h-4 w-4 shrink-0" />
                          )}
                          <span className={cn(!on && "line-through")}>{t(FEATURE_LABELS[key])}</span>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="flex gap-2 pt-2">
                    <Button size="sm" variant="secondary" className="flex-1" onClick={() => openEdit(plan)}>
                      <Pencil className="h-4 w-4" /> {t("Modifier")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10"
                      aria-label={t("Désactiver le plan")}
                      onClick={() => handleDeactivate(plan)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {inactivePlans.length > 0 && (
          <div className="mt-10">
            <h3 className="mb-4 font-semibold text-muted-foreground">{t("Plans désactivés")}</h3>
            <div className="space-y-2">
              {inactivePlans.map((plan) => (
                <div key={plan.id} className="flex items-center justify-between rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                  <span className="font-medium line-through">{plan.name}</span>
                  <span>{isFreePlan(plan) ? t("Gratuit") : `${formatAmount(plan.monthlyPrice, plan.currency)}/${t("mois")}`}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </DataGate>

      <Dialog open={dialogOpen} onOpenChange={(o) => !o && setDialogOpen(false)}>
        <DialogContent className="max-h-[90vh] sm:max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? t("Modifier le plan") : t("Créer un plan tarifaire")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 space-y-1.5">
                <Label>{t("Nom du plan *")}</Label>
                <Input required placeholder={t("Ex: Starter, Pro, Enterprise")} value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label>{t("Description")}</Label>
                <Input placeholder={t("Courte description du plan")} value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </div>

            <fieldset className="space-y-3 rounded-lg border p-4">
              <legend className="px-1 text-sm font-semibold">{t("Tarif")}</legend>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={isFree}
                  onCheckedChange={(checked) => {
                    setIsFree(checked === true);
                    if (checked === true) {
                      setMonthlyInput("");
                      setAnnualInput("");
                    }
                  }}
                />
                {t("Plan gratuit (sans abonnement ni date de fin)")}
              </label>
              {!isFree && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>{t("Prix mensuel (XAF) *")}</Label>
                    <NumericInput mode="decimal" placeholder={t("Obligatoire")} value={monthlyInput} onValueChange={setMonthlyInput} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t("Prix annuel (XAF)")}</Label>
                    <NumericInput mode="decimal" placeholder={t("Optionnel")} value={annualInput} onValueChange={setAnnualInput} />
                    {monthly > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {freeMonths > 0
                          ? `${freeMonths} ${t(freeMonths > 1 ? "mois offerts" : "mois offert")} ${t("par rapport au mensuel")}`
                          : `${t("Suggestion")} : ${formatAmount(monthly * 10)} (${t("2 mois offerts")})`}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </fieldset>

            <fieldset className="grid grid-cols-3 gap-4 rounded-lg border p-4">
              <legend className="px-1 text-sm font-semibold">{t("Limites")}</legend>
              {limitInput(t("Flottes"), fleets, setFleets)}
              {limitInput(t("Véhicules"), vehicles, setVehicles)}
              {limitInput(t("Conducteurs"), drivers, setDrivers)}
            </fieldset>

            <fieldset className="space-y-2 rounded-lg border p-4">
              <legend className="px-1 text-sm font-semibold">{t("Fonctionnalités incluses")}</legend>
              {featuresLoading ? (
                <p className="text-sm text-muted-foreground">{t("Chargement…")}</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {planFeatures.map((feat, idx) => (
                    <label key={feat.key} className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={feat.enabled}
                        onCheckedChange={(checked) =>
                          setPlanFeatures((prev) => prev.map((f, i) => (i === idx ? { ...f, enabled: checked === true } : f)))
                        }
                      />
                      <span>{t(FEATURE_LABELS[feat.key as PlanFeatureKey] ?? feat.label)}</span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>{t("Ordre d'affichage")}</Label>
                <NumericInput mode="integer" value={sortOrder} onValueChange={setSortOrder} />
              </div>
              <label className="mt-6 flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox checked={recommended} onCheckedChange={(c) => setRecommended(c === true)} />
                {t("Mettre en avant (« Recommandé »)")}
              </label>
            </div>

            {validationErrors.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
                {validationErrors.map((msg) => (
                  <li key={msg}>• {msg}</li>
                ))}
              </ul>
            )}
            {formError && <p className="text-sm text-destructive">{formError}</p>}
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>{t("Annuler")}</Button>
              <Button type="submit" disabled={submitting || validationErrors.length > 0}>
                {submitting ? t("Enregistrement…") : editing ? t("Mettre à jour") : t("Créer le plan")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
