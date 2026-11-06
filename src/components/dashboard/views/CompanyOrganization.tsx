"use client";

import { useEffect, useRef, useState } from "react";
import {
  Building2,
  Factory,
  FileBadge,
  GitBranchPlus,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Power,
  Store,
  Trash2,
  Truck,
  Upload,
  UserRound,
  Users,
  Warehouse,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { InfoRow, ProgressMeter, SectionCard } from "../DashboardKit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SecureImage } from "@/components/ui/secure-image";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  LEGAL_FORMS,
  SECTORS,
  SITE_TYPES,
  attachFleetToSite,
  createCompanySite,
  deleteCompanySite,
  fetchOrganizationProfile,
  fetchOrganizationStructure,
  setCompanySiteActive,
  updateCompanySite,
  updateOrganizationProfile,
  uploadOrganizationLogo,
  type CompanySite,
  type OrganizationProfile,
  type OrganizationProfileBody,
  type SiteBody,
  type StructureFleet,
} from "@/lib/api/organization";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { WorkTimePanel } from "../planning/WorkTimePanel";
import { appLocale } from "@/lib/i18n-messages";

const SITE_ICONS: Record<string, LucideIcon> = {
  HEAD_OFFICE: Building2,
  DEPOT: Warehouse,
  AGENCY: Store,
  WORKSHOP: Wrench,
};

const SELECT_CLASS = "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";

function errorMessage(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}

/** Fiche de l'entreprise, sites et organigramme. L'administrateur modifie, le gestionnaire consulte. */
export function CompanyOrganization({ readOnly = false }: { readOnly?: boolean }) {
  const { t } = useLang();
  const { data: profile, loading, error, refetch } = useApiQuery(fetchOrganizationProfile, []);
  const { data: structure, refetch: refetchStructure } = useApiQuery(fetchOrganizationStructure, []);

  function reload() {
    void refetch();
    void refetchStructure();
  }

  return (
    <div>
      <PageHeader
        title={t("Organisation")}
        description={
          readOnly
            ? t("Votre entreprise, ses sites et les flottes qui vous sont confiées.")
            : t("La fiche de votre entreprise, ses sites et la répartition de vos flottes.")
        }
      />
      <DataGate loading={loading} error={error}>
        {profile && (
          <>
            <CompanyBanner profile={profile} readOnly={readOnly} onChanged={reload} />
            <Tabs defaultValue="profile" className="mt-6">
              <div className="overflow-x-auto">
                <TabsList>
                  <TabsTrigger value="profile">{t("Fiche entreprise")}</TabsTrigger>
                  <TabsTrigger value="sites">
                    {t("Sites")} ({structure?.sites.length ?? profile.siteCount})
                  </TabsTrigger>
                  <TabsTrigger value="structure">{t("Organigramme")}</TabsTrigger>
                  <TabsTrigger value="worktime">{t("Temps de travail")}</TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="profile">
                {readOnly ? <ProfileView profile={profile} /> : <ProfileForm profile={profile} onSaved={reload} />}
              </TabsContent>
              <TabsContent value="sites">
                <SitesPanel sites={structure?.sites ?? []} readOnly={readOnly} onChanged={reload} />
              </TabsContent>
              <TabsContent value="structure">
                <StructurePanel
                  companyName={profile.organizationName}
                  sites={structure?.sites ?? []}
                  fleets={structure?.fleets ?? []}
                  managers={structure?.managers ?? []}
                  readOnly={readOnly}
                  onChanged={reload}
                />
              </TabsContent>
              <TabsContent value="worktime">
                <WorkTimePanel readOnly={readOnly} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </DataGate>
    </div>
  );
}

function CompanyBanner({
  profile,
  readOnly,
  onChanged,
}: {
  profile: OrganizationProfile;
  readOnly: boolean;
  onChanged: () => void;
}) {
  const { t } = useLang();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  async function handleLogo(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setLogoError(null);
    try {
      await uploadOrganizationLogo(file);
      onChanged();
    } catch (e) {
      setLogoError(errorMessage(e, t("Échec de l'upload photo.")));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const since = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString(appLocale(), { month: "long", year: "numeric" })
    : null;
  const counts = [
    { label: t("Sites"), value: profile.siteCount },
    { label: t("Flottes"), value: profile.fleetCount },
    { label: t("Véhicules"), value: profile.vehicleCount },
    { label: t("Conducteurs"), value: profile.driverCount },
    { label: t("Gestionnaires"), value: profile.managerCount },
  ];

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-dashboard">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="group relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-primary/10">
            {profile.logoUrl ? (
              <SecureImage src={profile.logoUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <Building2 className="h-9 w-9 text-primary" />
            )}
            {!readOnly && (
              <button
                type="button"
                aria-label={t("Changer le logo")}
                title={t("Changer le logo")}
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="absolute inset-0 flex items-center justify-center bg-fleet-dark/60 text-white opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
              >
                <Upload className="h-5 w-5" />
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleLogo(e.target.files?.[0])}
            />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-xl font-bold">{profile.organizationName}</h2>
            <p className="text-sm text-muted-foreground">
              {[
                profile.sector ? codeLabel(profile.sector, "sector") : null,
                profile.city,
                since ? `${t("Depuis")} ${since}` : null,
              ]
                .filter(Boolean)
                .join(" · ") || t("Fiche à compléter")}
            </p>
            {logoError && <p className="mt-1 text-xs text-destructive">{logoError}</p>}
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-x-6 gap-y-2 sm:grid-cols-5">
          {counts.map((c) => (
            <div key={c.label}>
              <dd className="font-display text-xl font-bold tabular-nums">{c.value}</dd>
              <dt className="text-xs text-muted-foreground">{c.label}</dt>
            </div>
          ))}
        </dl>
      </div>
      {!readOnly && profile.completeness < 100 && (
        <div className="mt-5 border-t border-border/60 pt-4">
          <ProgressMeter
            label={t("Fiche complétée")}
            value={profile.completeness}
            display={`${profile.completeness} %`}
            tone={profile.completeness >= 75 ? "success" : "warning"}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t("Il manque :")} {profile.missingFields.map((f) => codeLabel(f, "companyField")).join(", ")}
          </p>
        </div>
      )}
    </div>
  );
}

function ProfileView({ profile }: { profile: OrganizationProfile }) {
  const { t } = useLang();
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SectionCard title={t("Identité légale")} icon={FileBadge}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <InfoRow label={t("Raison sociale")} value={profile.legalName} />
          <InfoRow label={t("Forme juridique")} value={profile.legalForm ? codeLabel(profile.legalForm, "legalForm") : null} />
          <InfoRow label={t("Numéro RCCM")} value={profile.registrationNumber} />
          <InfoRow label={t("Numéro NIU")} value={profile.taxId} />
          <InfoRow label={t("Secteur d'activité")} value={profile.sector ? codeLabel(profile.sector, "sector") : null} />
        </dl>
      </SectionCard>
      <SectionCard title={t("Coordonnées")} icon={Phone}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <InfoRow label={t("Adresse")} value={profile.address} />
          <InfoRow label={t("Ville")} value={profile.city} />
          <InfoRow label={t("Téléphone")} value={profile.companyPhone} />
          <InfoRow label={t("Email")} value={profile.companyEmail} />
          <InfoRow label={t("Site web")} value={profile.website} />
          <InfoRow
            label={t("Administrateur")}
            value={[profile.firstName, profile.lastName].filter(Boolean).join(" ")}
          />
        </dl>
      </SectionCard>
    </div>
  );
}

function toBody(profile: OrganizationProfile): OrganizationProfileBody {
  return {
    organizationName: profile.organizationName ?? "",
    legalName: profile.legalName ?? "",
    legalForm: profile.legalForm ?? "",
    registrationNumber: profile.registrationNumber ?? "",
    taxId: profile.taxId ?? "",
    sector: profile.sector ?? "",
    address: profile.address ?? "",
    city: profile.city ?? "",
    country: profile.country ?? "CM",
    companyPhone: profile.companyPhone ?? "",
    companyEmail: profile.companyEmail ?? "",
    website: profile.website ?? "",
  };
}

function ProfileForm({ profile, onSaved }: { profile: OrganizationProfile; onSaved: () => void }) {
  const { t } = useLang();
  const [form, setForm] = useState<OrganizationProfileBody>(() => toBody(profile));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => setForm(toBody(profile)), [profile]);

  function set<K extends keyof OrganizationProfileBody>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setMessage(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await updateOrganizationProfile(form);
      setMessage({ ok: true, text: t("Fiche enregistrée.") });
      onSaved();
    } catch (err) {
      setMessage({ ok: false, text: errorMessage(err, t("Erreur lors de la sauvegarde")) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void save(e)} className="grid gap-6 lg:grid-cols-2">
      <SectionCard title={t("Identité légale")} description={t("Ces informations figurent sur vos documents officiels.")} icon={FileBadge}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="org-name">{t("Nom de l'entreprise")} *</Label>
            <Input id="org-name" required value={form.organizationName} onChange={(e) => set("organizationName", e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="org-legal">{t("Raison sociale")}</Label>
            <Input id="org-legal" value={form.legalName} onChange={(e) => set("legalName", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="org-form">{t("Forme juridique")}</Label>
            <select id="org-form" className={SELECT_CLASS} value={form.legalForm} onChange={(e) => set("legalForm", e.target.value)}>
              <option value="">{t("Choisir…")}</option>
              {LEGAL_FORMS.map((c) => (
                <option key={c} value={c}>{codeLabel(c, "legalForm")}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="org-sector">{t("Secteur d'activité")}</Label>
            <select id="org-sector" className={SELECT_CLASS} value={form.sector} onChange={(e) => set("sector", e.target.value)}>
              <option value="">{t("Choisir…")}</option>
              {SECTORS.map((c) => (
                <option key={c} value={c}>{codeLabel(c, "sector")}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="org-rccm">{t("Numéro RCCM")}</Label>
            <Input id="org-rccm" value={form.registrationNumber} placeholder="RC/YAO/2024/B/1234" onChange={(e) => set("registrationNumber", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="org-niu">{t("Numéro NIU")}</Label>
            <Input id="org-niu" value={form.taxId} placeholder="M012345678901A" onChange={(e) => set("taxId", e.target.value)} />
          </div>
        </div>
      </SectionCard>
      <SectionCard title={t("Coordonnées")} description={t("Visibles par vos gestionnaires.")} icon={Phone}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="org-address">{t("Adresse")}</Label>
            <Input id="org-address" value={form.address} onChange={(e) => set("address", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="org-city">{t("Ville")}</Label>
            <Input id="org-city" value={form.city} onChange={(e) => set("city", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="org-phone">{t("Téléphone")}</Label>
            <Input id="org-phone" value={form.companyPhone} placeholder="+237 6XX XX XX XX" onChange={(e) => set("companyPhone", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="org-email">{t("Email")}</Label>
            <Input id="org-email" type="email" value={form.companyEmail} onChange={(e) => set("companyEmail", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="org-web">{t("Site web")}</Label>
            <Input id="org-web" value={form.website} placeholder="www.exemple.cm" onChange={(e) => set("website", e.target.value)} />
          </div>
        </div>
      </SectionCard>
      <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
        <Button type="submit" disabled={saving || !form.organizationName.trim()}>
          {saving ? t("Sauvegarde…") : t("Sauvegarder les modifications")}
        </Button>
        {message && (
          <p role="status" className={message.ok ? "text-sm text-success" : "text-sm text-destructive"}>
            {message.text}
          </p>
        )}
      </div>
    </form>
  );
}

const EMPTY_SITE: SiteBody = { name: "", siteType: "DEPOT", address: "", city: "", phone: "" };

function SitesPanel({
  sites,
  readOnly,
  onChanged,
}: {
  sites: CompanySite[];
  readOnly: boolean;
  onChanged: () => void;
}) {
  const { t } = useLang();
  const [editing, setEditing] = useState<CompanySite | "new" | null>(null);
  const [form, setForm] = useState<SiteBody>(EMPTY_SITE);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<CompanySite | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function open(site: CompanySite | "new") {
    setEditing(site);
    setFormError(null);
    setForm(
      site === "new"
        ? EMPTY_SITE
        : { name: site.name, siteType: site.siteType, address: site.address ?? "", city: site.city, phone: site.phone ?? "" }
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFormError(null);
    try {
      if (editing === "new") await createCompanySite(form);
      else await updateCompanySite(editing.id, form);
      setEditing(null);
      onChanged();
    } catch (err) {
      setFormError(errorMessage(err, t("Erreur lors de la sauvegarde")));
    } finally {
      setSaving(false);
    }
  }

  async function run(action: () => Promise<unknown>) {
    setActionError(null);
    try {
      await action();
      onChanged();
    } catch (err) {
      setActionError(errorMessage(err, t("L'opération a échoué.")));
    }
  }

  return (
    <div>
      {!readOnly && (
        <div className="mb-4 flex justify-end">
          <Button onClick={() => open("new")} className="gap-2">
            <Plus className="h-4 w-4" />
            {t("Ajouter un site")}
          </Button>
        </div>
      )}
      {actionError && <p className="mb-3 text-sm text-destructive">{actionError}</p>}
      {sites.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <Factory className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 font-medium">{t("Aucun site enregistré.")}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("Déclarez votre siège, vos dépôts, agences et ateliers pour y rattacher vos flottes.")}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sites.map((site) => {
            const Icon = SITE_ICONS[site.siteType] ?? Building2;
            return (
              <div key={site.id} className="flex flex-col rounded-2xl border border-border/60 bg-card p-5 shadow-dashboard">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{site.name}</p>
                    <p className="text-xs text-muted-foreground">{codeLabel(site.siteType, "siteType")}</p>
                  </div>
                  {!site.active && <Badge variant="muted">{t("Inactif")}</Badge>}
                </div>
                <div className="mt-4 flex-1 space-y-1.5 text-sm text-muted-foreground">
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{[site.address, site.city].filter(Boolean).join(", ")}</span>
                  </p>
                  {site.phone && (
                    <p className="flex items-center gap-2">
                      <Phone className="h-4 w-4 shrink-0" />
                      {site.phone}
                    </p>
                  )}
                  <p className="flex items-center gap-2">
                    <Truck className="h-4 w-4 shrink-0" />
                    {site.fleetCount} {t(site.fleetCount > 1 ? "flottes" : "flotte")}
                  </p>
                </div>
                {!readOnly && (
                  <div className="mt-4 flex gap-1 border-t border-border/60 pt-3">
                    <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => open(site)}>
                      <Pencil className="h-3.5 w-3.5" />
                      {t("Modifier")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => void run(() => setCompanySiteActive(site.id, !site.active))}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {t(site.active ? "Désactiver" : "Activer")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto gap-1.5 text-destructive hover:text-destructive"
                      aria-label={t("Supprimer")}
                      onClick={() => setToDelete(site)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t(editing === "new" ? "Ajouter un site" : "Modifier le site")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void save(e)} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="site-name">{t("Nom")} *</Label>
              <Input id="site-name" required value={form.name} placeholder={t("Ex. : Dépôt de Bonabéri")} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="site-type">{t("Type")} *</Label>
              <select id="site-type" className={SELECT_CLASS} value={form.siteType} onChange={(e) => setForm({ ...form, siteType: e.target.value })}>
                {SITE_TYPES.map((c) => (
                  <option key={c} value={c}>{codeLabel(c, "siteType")}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="site-city">{t("Ville")} *</Label>
              <Input id="site-city" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="site-address">{t("Adresse")}</Label>
              <Input id="site-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="site-phone">{t("Téléphone")}</Label>
              <Input id="site-phone" value={form.phone} placeholder="+237 6XX XX XX XX" onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            {formError && <p className="text-sm text-destructive sm:col-span-2">{formError}</p>}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="secondary" onClick={() => setEditing(null)}>{t("Annuler")}</Button>
              <Button type="submit" disabled={saving}>{saving ? t("Enregistrement…") : t("Enregistrer")}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={t("Supprimer ce site ?")}
        description={`${toDelete?.name ?? ""} · ${t("Un site qui accueille encore une flotte ne peut pas être supprimé.")}`}
        confirmLabel={t("Supprimer")}
        variant="destructive"
        onConfirm={async () => {
          const site = toDelete;
          setToDelete(null);
          if (site) await run(() => deleteCompanySite(site.id));
        }}
      />
    </div>
  );
}

function StructurePanel({
  companyName,
  sites,
  fleets,
  managers,
  readOnly,
  onChanged,
}: {
  companyName: string;
  sites: CompanySite[];
  fleets: StructureFleet[];
  managers: { id: string; fullName: string; email: string | null; phone: string | null; accountStatus: string; fleetCount: number }[];
  readOnly: boolean;
  onChanged: () => void;
}) {
  const { t } = useLang();
  const [error, setError] = useState<string | null>(null);
  const activeSites = sites.filter((s) => s.active);

  async function move(fleetId: string, siteId: string) {
    setError(null);
    try {
      await attachFleetToSite(fleetId, siteId || null);
      onChanged();
    } catch (e) {
      setError(errorMessage(e, t("L'opération a échoué.")));
    }
  }

  const groups: { key: string; title: string; icon: LucideIcon; subtitle?: string; fleets: StructureFleet[] }[] = [
    ...sites
      .map((s) => ({
        key: s.id,
        title: s.name,
        icon: SITE_ICONS[s.siteType] ?? Building2,
        subtitle: `${codeLabel(s.siteType, "siteType")} · ${s.city}`,
        fleets: fleets.filter((f) => f.siteId === s.id),
      }))
      .filter((g) => !readOnly || g.fleets.length > 0),
    {
      key: "none",
      title: t("Sans site"),
      icon: GitBranchPlus,
      subtitle: t("Flottes à rattacher à un site"),
      fleets: fleets.filter((f) => !f.siteId),
    },
  ].filter((g) => g.key !== "none" || g.fleets.length > 0);

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className={readOnly ? "xl:col-span-3" : "xl:col-span-2"}>
        <div className="mb-3 flex items-center gap-2 text-sm font-medium">
          <Building2 className="h-4 w-4 text-primary" />
          {companyName}
        </div>
        {error && <p className="mb-3 text-sm text-destructive">{error}</p>}
        {fleets.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            {t("Aucune flotte pour le moment.")}
          </p>
        ) : (
          <ol className="space-y-4 border-l-2 border-border/70 pl-4">
            {groups.map((group) => (
              <li key={group.key} className="rounded-2xl border border-border/60 bg-card shadow-dashboard">
                <div className="flex items-center gap-3 px-4 py-3">
                  <group.icon className="h-5 w-5 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{group.title}</p>
                    {group.subtitle && <p className="truncate text-xs text-muted-foreground">{group.subtitle}</p>}
                  </div>
                  <Badge variant="muted" className="ml-auto">{group.fleets.length}</Badge>
                </div>
                {group.fleets.length > 0 && (
                  <ul className="divide-y divide-border/60 border-t border-border/60">
                    {group.fleets.map((fleet) => (
                      <li key={fleet.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{fleet.name}</p>
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <UserRound className="h-3 w-3 shrink-0" />
                            <span className="truncate">{fleet.managerName ?? t("Sans gestionnaire")}</span>
                            {fleet.managerStatus && fleet.managerStatus !== "ACTIVE" && (
                              <Badge variant="warning" className="ml-1">{codeLabel(fleet.managerStatus)}</Badge>
                            )}
                          </div>
                        </div>
                        <p className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {fleet.vehicleCount} {t(fleet.vehicleCount > 1 ? "véhicules" : "véhicule")} · {fleet.driverCount} {t(fleet.driverCount > 1 ? "chauffeurs" : "conducteur")}
                        </p>
                        {!readOnly && (
                          <select
                            aria-label={t("Site de rattachement")}
                            className="h-9 rounded-lg border border-input bg-background px-2 text-xs sm:w-44"
                            value={fleet.siteId ?? ""}
                            onChange={(e) => void move(fleet.id, e.target.value)}
                          >
                            <option value="">{t("Sans site")}</option>
                            {activeSites.map((s) => (
                              <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                          </select>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
      {!readOnly && (
        <SectionCard title={t("Gestionnaires")} icon={Users} flush>
          {managers.length === 0 ? (
            <p className="px-5 pb-4 text-sm text-muted-foreground">{t("Aucun gestionnaire enregistré pour le moment.")}</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {managers.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {m.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.fullName}</p>
                    <p className="truncate text-xs text-muted-foreground">{m.phone || m.email || "-"}</p>
                  </div>
                  {m.accountStatus !== "ACTIVE" ? (
                    <Badge variant="warning">{codeLabel(m.accountStatus)}</Badge>
                  ) : (
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {m.fleetCount} {t(m.fleetCount > 1 ? "flottes" : "flotte")}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}
    </div>
  );
}
