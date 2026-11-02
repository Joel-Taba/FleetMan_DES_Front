"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Search, ChevronLeft, ChevronRight, Eye, Plus, Truck, Pause, Play, Archive } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PasswordInput } from "@/components/ui/password-input";
import { Tooltip } from "@/components/ui/tooltip";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  assignFleetsToManager,
  deleteFleetManager,
  reactivateFleetManager,
  suspendFleetManager,
  fetchAdminFleets,
  fetchFleetManagers,
  fetchManagerFleets,
} from "@/lib/api/admin";
import { isPasswordStrong } from "@/lib/password";
import type { FleetResponse } from "@/lib/api/types/manager";
import type { AdminUserDetail } from "@/lib/api/types/admin";
import {
  createFleetManagerOfflineAware,
} from "@/lib/offline/mutations/admin-mutations";
import { useAdminEntityList } from "@/lib/offline/hooks/useAdminEntityList";
import {
  formatLastLogin,
  managerFullName,
  managerInitials,
} from "@/lib/api/mappers/admin";
import { ApiError } from "@/lib/api/mock-wrapper";
import { useLang } from "@/lib/i18n";

const PHONE_REGEX = /^\+?[0-9]{8,15}$/;

function accountStatusOf(m: AdminUserDetail): "ACTIVE" | "SUSPENDED" | "CLOSED" {
  return m.accountStatus ?? (m.isActive === false ? "SUSPENDED" : "ACTIVE");
}

export function ManagersManagement() {
  const { t } = useLang();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const { data: managers, loading, error, refetch } = useAdminEntityList({
    entityType: "fleetManager",
    fetcher: fetchFleetManagers,
  });

  // ── Création d'un gestionnaire ──────────────────────────────────────────
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  // ── Assignation de flottes ──────────────────────────────────────────────
  const [assignTarget, setAssignTarget] = useState<{ id: string; name: string } | null>(null);
  const [allFleets, setAllFleets] = useState<FleetResponse[]>([]);
  const [fleetsLoading, setFleetsLoading] = useState(false);
  const [selectedFleetIds, setSelectedFleetIds] = useState<Set<string>>(new Set());
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  // Garde synchrone anti double-clic : `disabled={assigning}` ne prend effet qu'au
  // prochain rendu React, donc un double-clic rapide peut envoyer deux requêtes
  // avant que le bouton ne soit désactivé. Un ref est lu/écrit immédiatement.
  const createInFlightRef = useRef(false);
  const assignInFlightRef = useRef(false);

  // ── Suppression d'un gestionnaire ────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteInFlightRef = useRef(false);

  const managerNameById = useMemo(
    () => new Map((managers ?? []).map((m) => [m.id, managerFullName(m)])),
    [managers]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return (managers ?? []).filter((m) => {
      const name = managerFullName(m).toLowerCase();
      const status = accountStatusOf(m);
      const matchSearch =
        name.includes(q) ||
        (m.email ?? "").toLowerCase().includes(q) ||
        (m.companyName ?? "").toLowerCase().includes(q);
      // Les comptes clôturés restent consultables mais sont masqués par défaut.
      const matchStatus = statusFilter === "all" ? status !== "CLOSED" : status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [managers, search, statusFilter]);

  const [suspendTarget, setSuspendTarget] = useState<{ id: string; name: string } | null>(null);
  const [suspendReason, setSuspendReason] = useState("");

  async function handleStatus(id: string, action: () => Promise<void>) {
    setTogglingId(id);
    setToggleError(null);
    try {
      await action();
      setSuspendTarget(null);
      setSuspendReason("");
      await refetch();
    } catch (err) {
      setToggleError(
        err instanceof ApiError ? err.message : t("Impossible de modifier le statut du compte.")
      );
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    if (deleteInFlightRef.current) return;
    deleteInFlightRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteFleetManager(deleteTarget.id);
      setDeleteTarget(null);
      await refetch();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : t("Clôture impossible."));
    } finally {
      deleteInFlightRef.current = false;
      setDeleting(false);
    }
  }

  function resetCreateForm() {
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setConfirm("");
    setCreateError(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (createInFlightRef.current) return;
    setCreateError(null);
    if (!firstName.trim() && !lastName.trim()) {
      setCreateError(t("Le prénom ou le nom doit être renseigné."));
      return;
    }
    if (!PHONE_REGEX.test(phone.trim())) {
      setCreateError(
        t("Le numéro de téléphone ne doit contenir que des chiffres (avec un + optionnel en préfixe).")
      );
      return;
    }
    if (!isPasswordStrong(password)) {
      setCreateError(
        t("Le mot de passe doit contenir au moins 10 caractères, une majuscule, une minuscule, un chiffre et un symbole.")
      );
      return;
    }
    if (password !== confirm) {
      setCreateError(t("Les mots de passe ne correspondent pas."));
      return;
    }
    createInFlightRef.current = true;
    setCreating(true);
    try {
      const username =
        `${firstName}.${lastName}`.toLowerCase().replace(/\s+/g, "") ||
        email.split("@")[0];
      await createFleetManagerOfflineAware({
        username,
        password,
        email,
        phone: phone.trim(),
        firstName,
        lastName,
      });
      setCreateOpen(false);
      resetCreateForm();
      refetch();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : t("Création impossible."));
    } finally {
      createInFlightRef.current = false;
      setCreating(false);
    }
  }

  async function openAssignDialog(manager: { id: string; firstName: string; lastName: string }) {
    setAssignTarget({ id: manager.id, name: `${manager.firstName} ${manager.lastName}`.trim() });
    setAssignError(null);
    setFleetsLoading(true);
    try {
      const [fleets, managerFleets] = await Promise.all([
        fetchAdminFleets(),
        fetchManagerFleets(manager.id),
      ]);
      // Seules les flottes confiées à un autre gestionnaire peuvent lui être transférées.
      const own = new Set(managerFleets.map((f) => f.id));
      setAllFleets(fleets.filter((f) => !own.has(f.id)));
      setSelectedFleetIds(new Set());
    } catch (err) {
      setAssignError(err instanceof ApiError ? err.message : t("Chargement des flottes impossible."));
    } finally {
      setFleetsLoading(false);
    }
  }

  function toggleFleetSelection(fleetId: string) {
    setSelectedFleetIds((prev) => {
      const next = new Set(prev);
      if (next.has(fleetId)) next.delete(fleetId);
      else next.add(fleetId);
      return next;
    });
  }

  async function handleAssignSubmit() {
    if (!assignTarget || selectedFleetIds.size === 0) return;
    if (assignInFlightRef.current) return;
    assignInFlightRef.current = true;
    setAssigning(true);
    setAssignError(null);
    try {
      await assignFleetsToManager(assignTarget.id, Array.from(selectedFleetIds));
      setAssignTarget(null);
      refetch();
    } catch (err) {
      setAssignError(err instanceof ApiError ? err.message : t("Transfert impossible."));
    } finally {
      assignInFlightRef.current = false;
      setAssigning(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={t("Gestionnaires de Flottes")}
        description={t("Les gestionnaires de votre entreprise : confiez-leur des flottes, suspendez ou clôturez leur compte.")}
      >
        <Dialog
          open={createOpen}
          onOpenChange={(o) => {
            setCreateOpen(o);
            if (!o) resetCreateForm();
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" />
              {t("Créer un gestionnaire")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{t("Nouveau gestionnaire de flotte")}</DialogTitle>
            </DialogHeader>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleCreate}>
              <div className="space-y-2">
                <Label htmlFor="mgr-prenom">{t("Prénom")}</Label>
                <Input id="mgr-prenom" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="mgr-nom">{t("Nom")}</Label>
                <Input id="mgr-nom" value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </div>
              <p className="col-span-2 text-xs text-muted-foreground">
                {t("Le gestionnaire rejoint votre entreprise ; vous lui confierez ensuite des flottes.")}
              </p>
              <div className="col-span-2 space-y-2">
                <Label htmlFor="mgr-email">{t("Email")}</Label>
                <Input
                  id="mgr-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="col-span-2 space-y-2">
                <Label htmlFor="mgr-tel">{t("Téléphone")}</Label>
                <Input
                  id="mgr-tel"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t("+237 6XX XX XX XX")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="mgr-pwd">{t("Mot de passe")}</Label>
                <PasswordInput
                  id="mgr-pwd"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="mgr-pwd2">{t("Confirmer")}</Label>
                <PasswordInput
                  id="mgr-pwd2"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
              {createError && (
                <p className="col-span-2 text-sm text-destructive">{createError}</p>
              )}
              <div className="col-span-2 flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                  {t("Annuler")}
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? t("Création…") : t("Créer")}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative max-w-md flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("Rechercher...")}
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">{t("Tous (hors clôturés)")}</option>
          <option value="ACTIVE">{t("Actifs")}</option>
          <option value="SUSPENDED">{t("Suspendus")}</option>
          <option value="CLOSED">{t("Clôturés")}</option>
        </select>
      </div>

      {toggleError && <p className="mb-4 text-sm text-destructive">{toggleError}</p>}
      {deleteError && <p className="mb-4 text-sm text-destructive">{deleteError}</p>}

      <DataGate loading={loading} error={error} empty={filtered.length === 0}>
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/50 text-left [&_th]:px-4 [&_th]:py-3 [&_th]:font-medium">
              <tr>
                <th>{t("Manager")}</th>
                <th className="hidden md:table-cell">{t("Flottes")}</th>
                <th>{t("Statut")}</th>
                <th className="hidden lg:table-cell">{t("Inscription")}</th>
                <th className="text-right">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((m, i) => {
                const status = accountStatusOf(m);
                return (
                  <tr key={m.id} className={i % 2 ? "bg-muted/20" : ""}>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                          {managerInitials(m)}
                        </div>
                        <div>
                          <p className="font-semibold">{managerFullName(m)}</p>
                          <p className="text-xs text-muted-foreground">{m.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-4 py-4 md:table-cell">
                      {m.fleetCount ?? 0}
                    </td>
                    <td className="px-4 py-4">
                      <Badge variant={status === "ACTIVE" ? "success" : status === "SUSPENDED" ? "warning" : "muted"}>
                        {status === "ACTIVE" ? t("Actif") : status === "SUSPENDED" ? t("Suspendu") : t("Clôturé")}
                      </Badge>
                      {status === "SUSPENDED" && m.suspensionReason && (
                        <p className="mt-1 max-w-[14rem] truncate text-xs text-muted-foreground" title={m.suspensionReason}>
                          {m.suspensionReason}
                        </p>
                      )}
                    </td>
                    <td className="hidden px-4 py-4 text-muted-foreground lg:table-cell">
                      {formatLastLogin(m.lastLoginAt)}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center justify-end gap-2">
                        {status === "ACTIVE" && (
                          <Tooltip label={t("Suspendre")}>
                            <button
                              type="button"
                              disabled={togglingId === m.id}
                              aria-label={t("Suspendre")}
                              onClick={() => setSuspendTarget({ id: m.id, name: managerFullName(m) })}
                              className="flex rounded-full p-2 text-success hover:bg-warning/10 hover:text-warning disabled:opacity-50"
                            >
                              <Pause className="h-4 w-4" />
                            </button>
                          </Tooltip>
                        )}
                        {status === "SUSPENDED" && (
                          <Tooltip label={t("Réactiver")}>
                            <button
                              type="button"
                              disabled={togglingId === m.id}
                              aria-label={t("Réactiver")}
                              onClick={() => void handleStatus(m.id, () => reactivateFleetManager(m.id))}
                              className="flex rounded-full p-2 text-warning hover:bg-success/10 hover:text-success disabled:opacity-50"
                            >
                              <Play className="h-4 w-4" />
                            </button>
                          </Tooltip>
                        )}
                        {status === "ACTIVE" && (
                          <Tooltip label={t("Lui transférer des flottes")}>
                            <button
                              type="button"
                              className="flex rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-primary"
                              aria-label={t("Lui transférer des flottes")}
                              onClick={() => void openAssignDialog(m)}
                            >
                              <Truck className="h-4 w-4" />
                            </button>
                          </Tooltip>
                        )}
                        <Tooltip label={t("Voir le profil")}>
                          <Link
                            href={`/dashboard/admin/managers/${m.id}`}
                            className="flex rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-primary"
                            aria-label={t("Voir le profil")}
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Tooltip>
                        {status !== "CLOSED" && (
                        <Tooltip label={t("Clôturer le compte")}>
                          <button
                            type="button"
                            className="flex rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-destructive"
                            aria-label={t("Clôturer le compte")}
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({ id: m.id, name: managerFullName(m) });
                            }}
                          >
                            <Archive className="h-4 w-4" />
                          </button>
                        </Tooltip>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
            <span>{filtered.length} {t("gestionnaire(s)")}</span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="secondary" size="sm" disabled>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </DataGate>

      <Dialog open={!!assignTarget} onOpenChange={(o) => !o && setAssignTarget(null)}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {t("Lui transférer des flottes")} {assignTarget ? `— ${assignTarget.name}` : ""}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Véhicules, chauffeurs et plannings suivent la flotte ; ses dépenses passées restent à l'ancien gestionnaire. Une flotte avec des trajets ou affectations en cours ou prévus ne peut pas être transférée.")}
          </p>
          {fleetsLoading ? (
            <p className="text-sm text-muted-foreground">{t("Chargement…")}</p>
          ) : allFleets.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("Aucune autre flotte dans l'entreprise. Créez une flotte sur la page « Flottes ».")}
            </p>
          ) : (
            <div className="space-y-1 rounded-lg border p-2">
              {allFleets.map((fleet) => (
                <label
                  key={fleet.id}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-2 text-sm hover:bg-muted/50"
                >
                  <span className="flex items-center gap-2">
                    <Checkbox
                      checked={selectedFleetIds.has(fleet.id)}
                      onCheckedChange={() => toggleFleetSelection(fleet.id)}
                    />
                    {fleet.name}
                  </span>
                  {fleet.managerUserId && (
                    <span className="text-xs text-muted-foreground">
                      {managerNameById.get(fleet.managerUserId) ?? "—"}
                    </span>
                  )}
                </label>
              ))}
            </div>
          )}
          {assignError && <p className="text-sm text-destructive">{assignError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAssignTarget(null)}>
              {t("Annuler")}
            </Button>
            <Button onClick={handleAssignSubmit} disabled={assigning || selectedFleetIds.size === 0}>
              {assigning ? t("Transfert…") : t("Transférer")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!suspendTarget} onOpenChange={(o) => !o && setSuspendTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Suspendre")} {suspendTarget ? `— ${suspendTarget.name}` : ""}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Le gestionnaire ne pourra plus se connecter et ses flottes seront gelées (aucun nouveau trajet ni affectation ; les trajets en cours peuvent se terminer) jusqu'à sa réactivation ou au transfert de ses flottes.")}
          </p>
          <div className="space-y-2">
            <Label htmlFor="suspend-reason">{t("Motif")}</Label>
            <Textarea id="suspend-reason" value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setSuspendTarget(null)}>{t("Annuler")}</Button>
            <Button
              variant="destructive"
              disabled={!suspendReason.trim() || togglingId !== null}
              onClick={() => suspendTarget && void handleStatus(suspendTarget.id, () => suspendFleetManager(suspendTarget.id, suspendReason.trim()))}
            >
              {t("Suspendre")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t("Clôturer ce compte ?")}
        description={
          deleteTarget
            ? `${t("Le compte de")} « ${deleteTarget.name} » ${t("sera clôturé : il ne pourra plus se connecter, son historique est conservé. Ses flottes doivent d'abord être transférées.")}`
            : ""
        }
        confirmLabel={t("Clôturer")}
        variant="destructive"
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
