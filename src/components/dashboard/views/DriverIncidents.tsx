"use client";

import { AlertTriangle, Camera, HelpCircle, Lock, ShieldAlert } from "lucide-react";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchMyIncidents } from "@/lib/api/manager";
import { formatDateTime } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { INCIDENT_STATUS_LABEL, sortIncidents } from "@/lib/incidents";
import { GlassBadge, GlassButton, GlassEmpty, GlassListItem, GlassNotice, IconTile, PageIntro } from "@/components/driver/glass";
import { INCIDENT_STATUS_TONE } from "./DriverIncidentDetail";

/** Tous mes incidents (déclarés par moi ou par mon gestionnaire), statut à jour. */
export function DriverIncidents() {
  const { t } = useLang();
  const { data, loading, error } = useApiQuery(fetchMyIncidents, []);
  const list = sortIncidents(data ?? []);

  return (
    <div className="space-y-6">
      <PageIntro title={t("Mes incidents")} subtitle={t("Suivez chaque dossier et répondez à votre gestionnaire.")} />
      <GlassButton href="/dashboard/driver/declarations/incident" icon={AlertTriangle} variant="danger" className="w-full">
        {t("Signaler un incident")}
      </GlassButton>
      {loading && !data ? <p className="text-sm text-white/60">{t("Chargement…")}</p> : null}
      {error && !data ? <GlassNotice tone="danger">{error}</GlassNotice> : null}
      {data && list.length === 0 ? <GlassEmpty icon={ShieldAlert} title={t("Aucun incident déclaré.")} /> : null}
      <ul className="space-y-3">
        {list.map((inc) => (
          <li key={inc.id}>
            <GlassListItem
              href={`/dashboard/driver/incidents/${inc.id}`}
              highlight={Boolean(inc.infoRequestPending) && inc.isOpen}
              leading={<IconTile icon={inc.infoRequestPending && inc.isOpen ? HelpCircle : ShieldAlert} tone={inc.isCritical ? "danger" : "warning"} />}
              title={`${codeLabel(inc.type)} · ${inc.vehicleRegistration ?? ""}`}
              subtitle={
                inc.infoRequestPending && inc.isOpen
                  ? t("Votre gestionnaire attend une réponse")
                  : `${formatDateTime(inc.incidentDateTime)} · ${codeLabel(inc.severity)}`
              }
              trailing={
                <span className="flex items-center gap-1.5">
                  {inc.vehicleImmobilized ? <Lock className="h-3.5 w-3.5 text-[#FCA5A5]" aria-label={t("Véhicule immobilisé")} /> : null}
                  {inc.photoCount ? (
                    <span className="inline-flex items-center gap-0.5 text-xs text-white/60"><Camera className="h-3.5 w-3.5" aria-hidden="true" />{inc.photoCount}</span>
                  ) : null}
                  <GlassBadge tone={INCIDENT_STATUS_TONE[inc.status] ?? "neutral"}>{t(INCIDENT_STATUS_LABEL[inc.status] ?? inc.status)}</GlassBadge>
                </span>
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
