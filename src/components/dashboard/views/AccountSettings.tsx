"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AtSign,
  Bell,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Circle,
  FileWarning,
  KeyRound,
  Languages,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { useLang } from "@/lib/i18n";
import { LANGUAGES } from "@/lib/i18n-messages";
import { getPrimaryRole } from "@/lib/auth/session";
import { getRoleLabel } from "@/lib/navigation";
import { fetchOrganizationProfile } from "@/lib/api/organization";
import { useApiQuery } from "@/hooks/use-api-query";
import { ProgressMeter, SectionCard } from "../DashboardKit";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { PasswordInput } from "@/components/ui/password-input";
import { cn } from "@/lib/utils";
import {
  changeMyPassword,
  fetchMyAccount,
  updateMyAccount,
  uploadMyProfilePicture,
} from "@/lib/api/account";
import { ApiError } from "@/lib/api/mock-wrapper";
import { PhoneInput } from "@/components/ui/phone-input";
import { parsePhoneValue, validatePhone } from "@/lib/phone";
import { SecureImage } from "@/components/ui/secure-image";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

/** Critères d'un mot de passe robuste, affichés un à un sous le champ. */
const PASSWORD_RULES: { label: string; test: (pw: string) => boolean }[] = [
  { label: "10 caractères minimum", test: (pw) => pw.length >= 10 },
  { label: "Une majuscule", test: (pw) => /[A-Z]/.test(pw) },
  { label: "Une minuscule", test: (pw) => /[a-z]/.test(pw) },
  { label: "Un chiffre", test: (pw) => /[0-9]/.test(pw) },
  { label: "Un symbole", test: (pw) => /[^A-Za-z0-9]/.test(pw) },
];

function passwordStrength(pw: string) {
  return PASSWORD_RULES.filter((rule) => rule.test(pw)).length;
}

type NotificationPref = { key: string; label: string; hint: string; icon: LucideIcon };

const NOTIFICATION_PREFS: NotificationPref[] = [
  { key: "email", label: "Email", hint: "Récapitulatifs et alertes importantes dans votre boîte mail.", icon: Mail },
  { key: "push", label: "Notifications push", hint: "Alertes instantanées dans le navigateur ou sur mobile.", icon: Smartphone },
  { key: "smsIncidents", label: "SMS · Incidents", hint: "Incidents critiques déclarés sur vos véhicules.", icon: TriangleAlert },
  { key: "smsDocuments", label: "SMS · Documents", hint: "Documents expirés ou sur le point d'expirer.", icon: FileWarning },
];

const PREFS_KEY = "fleetman-notification-prefs";

/** Préférences propres à ce navigateur ; toute erreur de stockage laisse les valeurs par défaut. */
function readPrefs(userId: string | undefined): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(`${PREFS_KEY}:${userId ?? "anon"}`);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function writePrefs(userId: string | undefined, prefs: Record<string, boolean>) {
  try {
    localStorage.setItem(`${PREFS_KEY}:${userId ?? "anon"}`, JSON.stringify(prefs));
  } catch {
    // stockage indisponible (navigation privée) : préférence gardée pour la session
  }
}

export function AccountSettings() {
  const { t, lang } = useLang();
  const { user, updateProfile, logout } = useAuth();
  const role = user ? getPrimaryRole(user.roles) : null;
  const companyRole = role === "FLEET_ADMIN" || role === "FLEET_MANAGER";
  const { data: organization } = useApiQuery(
    () => (companyRole ? fetchOrganizationProfile().catch(() => null) : Promise.resolve(null)),
    [companyRole]
  );
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [photoUrl, setPhotoUrl] = useState(user?.photoUrl ?? "");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState<string | null>(null);
  const [photoSaving, setPhotoSaving] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setFirstName(user.firstName ?? "");
    setLastName(user.lastName ?? "");
    setEmail(user.email ?? "");
    setPhone(user.phone ?? "");
    setPhotoUrl(user.photoUrl ?? "");
    setPrefs(readPrefs(user.id));
  }, [user]);

  function togglePref(key: string, value: boolean) {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    writePrefs(user?.id, next);
  }

  const initials = `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase() || "FM";
  const strength = passwordStrength(newPassword);

  const strengthLabel = useMemo(() => {
    if (!newPassword) return "";
    if (strength <= 2) return t("Faible");
    if (strength <= 4) return t("Moyen");
    return t("Robuste");
  }, [newPassword, strength, t]);

  function validateProfile() {
    const next: Record<string, string> = {};
    if (!email.trim()) next.email = t("L'email est obligatoire.");
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = t("Format email invalide.");
    if (phone.trim()) {
      const { country, national } = parsePhoneValue(phone);
      const phoneError = validatePhone(country, national);
      if (phoneError) next.phone = phoneError;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function validatePassword() {
    const next: Record<string, string> = {};
    if (!oldPassword) next.oldPassword = t("Saisissez l'ancien mot de passe.");
    if (strength < 5) {
      next.newPassword = t(
        "Mot de passe robuste requis : 10+ car., majuscule, minuscule, chiffre, symbole."
      );
    }
    if (newPassword !== confirmPassword) {
      next.confirmPassword = t("Les mots de passe ne correspondent pas.");
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function handlePhotoSelect(file: File | null) {
    if (!file || !file.type.startsWith("image/")) return;
    setPendingFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setPendingPhotoUrl(String(reader.result ?? ""));
    };
    reader.readAsDataURL(file);
  }

  async function confirmPhotoChange() {
    if (!pendingFile && !pendingPhotoUrl) return;
    setPhotoSaving(true);
    setSuccessMsg(null);
    try {
      if (pendingFile) {
        await uploadMyProfilePicture(pendingFile);
        // Le backend ne renvoie pas l'URL de la photo à l'upload (204 sans
        // corps) : on relit le profil pour récupérer la véritable URL courte
        // hébergée par le serveur. Persister l'aperçu base64 local à la place
        // (potentiellement plusieurs Mo) faisait planter saveSession() —
        // localStorage rejette l'écriture (QuotaExceededError) au-delà de sa
        // limite par origine.
        const refreshed = await fetchMyAccount();
        setPhotoUrl(refreshed.photoUrl ?? "");
        updateProfile({ photoUrl: refreshed.photoUrl ?? undefined });
      } else if (pendingPhotoUrl) {
        setPhotoUrl(pendingPhotoUrl);
        updateProfile({ photoUrl: pendingPhotoUrl });
      }
      setPendingPhotoUrl(null);
      setPendingFile(null);
      setSuccessMsg(t("Photo mise à jour."));
    } catch (err) {
      setErrors({
        photo: err instanceof ApiError ? err.message : t("Échec de l'upload photo."),
      });
    } finally {
      setPhotoSaving(false);
    }
  }

  async function handleSaveProfile() {
    if (!validateProfile()) return;
    setProfileSaving(true);
    setSuccessMsg(null);
    try {
      const updated = await updateMyAccount({
        firstName,
        lastName,
        email: email.trim(),
        phone: phone.trim() || undefined,
      });
      updateProfile({
        firstName: updated.firstName ?? firstName,
        lastName: updated.lastName ?? lastName,
        email: updated.email ?? email,
        phone: updated.phone ?? phone,
        photoUrl: updated.photoUrl ?? photoUrl,
      });
      setSuccessMsg(t("Profil enregistré."));
    } catch (err) {
      setErrors({
        form: err instanceof ApiError ? err.message : t("Impossible d'enregistrer le profil."),
      });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleChangePassword() {
    if (!validatePassword()) return;
    setPasswordSaving(true);
    setSuccessMsg(null);
    try {
      await changeMyPassword(oldPassword, newPassword);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMsg(t("Mot de passe mis à jour."));
    } catch (err) {
      setErrors({
        oldPassword:
          err instanceof ApiError ? err.message : t("Échec du changement de mot de passe."),
      });
    } finally {
      setPasswordSaving(false);
    }
  }

  const displayPhoto = pendingPhotoUrl ?? photoUrl;
  const fullName = [firstName, lastName].filter(Boolean).join(" ") || user?.username || t("Mon compte");
  const languageLabel = LANGUAGES.find((l) => l.code === lang)?.label ?? lang;

  const completion = [
    { label: t("Prénom et nom"), done: !!firstName.trim() && !!lastName.trim() },
    { label: t("Adresse email"), done: EMAIL_PATTERN.test(email.trim()) },
    { label: t("Numéro de téléphone"), done: !!phone.trim() },
    { label: t("Photo de profil"), done: !!photoUrl },
  ];
  const completionPct = Math.round((completion.filter((c) => c.done).length / completion.length) * 100);

  const sections: { id: string; label: string; icon: LucideIcon }[] = [
    { id: "profil", label: t("Informations personnelles"), icon: UserRound },
    { id: "securite", label: t("Sécurité"), icon: ShieldCheck },
    { id: "notifications", label: t("Notifications"), icon: Bell },
    { id: "session", label: t("Session"), icon: KeyRound },
  ];

  const strengthTone = strength <= 2 ? "bg-destructive" : strength <= 4 ? "bg-warning" : "bg-success";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-dashboard">
        <div className="relative h-28 bg-gradient-to-r from-primary via-primary/90 to-sky-400 sm:h-36">
          <div
            aria-hidden
            className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:18px_18px]"
          />
          <div aria-hidden className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10" />
        </div>
        <div className="flex flex-col gap-5 px-6 pb-6 sm:flex-row sm:items-end">
          <div className="relative -mt-14 shrink-0 self-start sm:-mt-16">
            {displayPhoto ? (
              <SecureImage
                src={displayPhoto}
                alt={t("Photo de profil")}
                width={128}
                height={128}
                className={cn(
                  "h-28 w-28 rounded-2xl object-cover shadow-lg ring-4 sm:h-32 sm:w-32",
                  pendingPhotoUrl ? "ring-warning" : "ring-card"
                )}
              />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-2xl bg-card bg-gradient-to-br from-primary/10 to-primary/25 font-display text-3xl font-bold text-primary shadow-lg ring-4 ring-card sm:h-32 sm:w-32">
                {initials}
              </div>
            )}
            <button
              type="button"
              className="absolute -bottom-2 -right-2 rounded-xl border bg-card p-2 shadow-md transition-colors hover:bg-muted"
              onClick={() => fileRef.current?.click()}
              aria-label={t("Téléverser une photo")}
              title={t("Changer la photo")}
            >
              <Camera className="h-4 w-4 text-primary" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handlePhotoSelect(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate font-display text-2xl font-bold">{fullName}</h1>
              {role && <Badge variant="default">{t(getRoleLabel(role))}</Badge>}
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
              <AtSign className="h-3.5 w-3.5" /> {user?.username}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              {email && (
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-3 py-1">
                  <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="truncate">{email}</span>
                </span>
              )}
              {phone && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1">
                  <Phone className="h-3.5 w-3.5 text-muted-foreground" /> {phone}
                </span>
              )}
              {organization?.organizationName && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1">
                  <Building2 className="h-3.5 w-3.5 text-muted-foreground" /> {organization.organizationName}
                </span>
              )}
            </div>
          </div>

          {pendingPhotoUrl && (
            <div className="flex shrink-0 gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={photoSaving}
                onClick={() => {
                  setPendingPhotoUrl(null);
                  setPendingFile(null);
                }}
              >
                {t("Annuler")}
              </Button>
              <Button type="button" size="sm" disabled={photoSaving} onClick={confirmPhotoChange}>
                {photoSaving ? t("Enregistrement…") : t("Valider la photo")}
              </Button>
            </div>
          )}
        </div>
        {errors.photo && <p className="px-6 pb-4 text-sm text-destructive">{errors.photo}</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <SectionCard title={t("Profil complété")} description={t("Un profil complet facilite le travail de vos interlocuteurs.")}>
            <ProgressMeter
              value={completionPct}
              display={`${completionPct} %`}
              tone={completionPct === 100 ? "success" : completionPct >= 50 ? "default" : "warning"}
            />
            <ul className="mt-4 space-y-2 text-sm">
              {completion.map((c) => (
                <li key={c.label} className="flex items-center gap-2">
                  {c.done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-muted-foreground/50" />
                  )}
                  <span className={c.done ? "" : "text-muted-foreground"}>{c.label}</span>
                </li>
              ))}
            </ul>
          </SectionCard>

          <nav className="hidden rounded-2xl border border-border/60 bg-card p-2 shadow-dashboard lg:block" aria-label={t("Sections du compte")}>
            {sections.map(({ id, label, icon: Icon }) => (
              <a
                key={id}
                href={`#${id}`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Icon className="h-4 w-4" /> {label}
              </a>
            ))}
          </nav>
        </aside>

        <div className="space-y-6 lg:col-span-2">
          {successMsg && (
            <p className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success" role="status">
              <CheckCircle2 className="h-4 w-4" /> {successMsg}
            </p>
          )}
          {errors.form && (
            <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
              {errors.form}
            </p>
          )}

          <div id="profil" className="scroll-mt-24">
            <SectionCard
              title={t("Informations personnelles")}
              description={t("Ces informations sont visibles par votre entreprise et utilisées pour vous contacter.")}
              icon={UserRound}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("Prénom")}</Label>
                  <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>{t("Nom")}</Label>
                  <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>{t("Email")}</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t("prenom.nom@entreprise.com")}
                    className={cn(errors.email && "border-destructive")}
                  />
                  {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>{t("Téléphone")}</Label>
                  <PhoneInput
                    value={phone}
                    onChange={setPhone}
                    inputClassName={cn(errors.phone && "border-destructive")}
                  />
                  {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
                </div>
              </div>
              <div className="mt-6 flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">{t("Votre identifiant de connexion ne change pas.")}</p>
                <Button type="button" onClick={handleSaveProfile} disabled={profileSaving}>
                  {profileSaving ? t("Enregistrement…") : t("Enregistrer les modifications")}
                </Button>
              </div>
            </SectionCard>
          </div>

          <div id="securite" className="scroll-mt-24">
            <SectionCard
              title={t("Sécurité")}
              description={t("Changez régulièrement votre mot de passe et ne le partagez jamais.")}
              icon={ShieldCheck}
            >
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("Ancien mot de passe")}</Label>
                  <PasswordInput
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    // "new-password" (et non "current-password") est la valeur standard
                    // reconnue par Chrome/Firefox pour dissuader le pré-remplissage
                    // automatique avec un mot de passe déjà enregistré : c'est à
                    // l'utilisateur de le saisir lui-même à chaque changement, pour
                    // garantir que c'est bien lui qui est devant l'écran.
                    autoComplete="new-password"
                    data-1p-ignore=""
                    data-lpignore="true"
                  />
                  {errors.oldPassword && <p className="text-xs text-destructive">{errors.oldPassword}</p>}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>{t("Nouveau mot de passe")}</Label>
                    <PasswordInput
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                    {errors.newPassword && <p className="text-xs text-destructive">{errors.newPassword}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>{t("Confirmer")}</Label>
                    <PasswordInput
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                    {errors.confirmPassword && <p className="text-xs text-destructive">{errors.confirmPassword}</p>}
                  </div>
                </div>

                <div className="rounded-xl border bg-muted/30 p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium">{t("Robustesse")}</span>
                    <span className={cn("font-semibold", !newPassword && "text-muted-foreground")}>
                      {newPassword ? strengthLabel : t("Saisissez un nouveau mot de passe")}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5" aria-hidden>
                    {PASSWORD_RULES.map((rule, i) => (
                      <span key={rule.label} className={cn("h-1.5 rounded-full", i < strength ? strengthTone : "bg-muted")} />
                    ))}
                  </div>
                  <ul className="mt-3 grid gap-1.5 text-xs sm:grid-cols-2">
                    {PASSWORD_RULES.map((rule) => {
                      const ok = rule.test(newPassword);
                      return (
                        <li key={rule.label} className={cn("flex items-center gap-1.5", ok ? "text-success" : "text-muted-foreground")}>
                          {ok ? <Check className="h-3.5 w-3.5" /> : <Circle className="h-3 w-3" />}
                          {t(rule.label)}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
              <div className="mt-6 flex justify-end border-t pt-4">
                <Button type="button" onClick={handleChangePassword} disabled={passwordSaving}>
                  <KeyRound className="h-4 w-4" />
                  {passwordSaving ? t("Mise à jour…") : t("Mettre à jour le mot de passe")}
                </Button>
              </div>
            </SectionCard>
          </div>

          <div id="notifications" className="scroll-mt-24">
            <SectionCard
              title={t("Préférences notifications")}
              description={t("Choisissez comment être prévenu. Les alertes dans l'application restent toujours actives.")}
              icon={Bell}
              flush
            >
              <ul className="divide-y">
                {NOTIFICATION_PREFS.map(({ key, label, hint, icon: Icon }) => (
                  <li key={key} className="flex items-center gap-4 px-5 py-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Label htmlFor={`pref-${key}`} className="font-medium">{t(label)}</Label>
                      <p className="text-xs text-muted-foreground">{t(hint)}</p>
                    </div>
                    <Switch
                      id={`pref-${key}`}
                      checked={prefs[key] ?? true}
                      onCheckedChange={(v) => togglePref(key, v)}
                    />
                  </li>
                ))}
              </ul>
            </SectionCard>
          </div>

          <div id="session" className="scroll-mt-24">
            <SectionCard title={t("Session")} description={t("Votre connexion sur cet appareil.")} icon={KeyRound}>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div className="rounded-xl bg-muted/40 p-3">
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><AtSign className="h-3.5 w-3.5" /> {t("Identifiant")}</dt>
                  <dd className="mt-1 truncate font-medium">{user?.username ?? "-"}</dd>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" /> {t("Rôle")}</dt>
                  <dd className="mt-1 truncate font-medium">{role ? t(getRoleLabel(role)) : "-"}</dd>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><Languages className="h-3.5 w-3.5" /> {t("Langue")}</dt>
                  <dd className="mt-1 truncate font-medium">{languageLabel}</dd>
                </div>
              </dl>
              <div className="mt-6 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MessageSquare className="h-3.5 w-3.5" /> {t("Pensez à vous déconnecter sur un poste partagé.")}
                </p>
                <Button type="button" variant="destructive" onClick={() => void logout()} className="gap-2">
                  <LogOut className="h-4 w-4" />
                  {t("Déconnexion")}
                </Button>
              </div>
            </SectionCard>
          </div>
        </div>
      </div>
    </div>
  );
}
