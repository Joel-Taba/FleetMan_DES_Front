import { apiFetch } from "@/lib/api/mock-wrapper";
import { ApiError, authorizedFetch, throwApiError, unwrapApiData } from "@/lib/api/client";
import type { AdminUserDetail } from "@/lib/api/types/admin";
import { tr } from "@/lib/i18n-messages";

export type AccountProfile = {
  id: string;
  username: string;
  email: string;
  phone?: string | null;
  firstName: string;
  lastName: string;
  photoUrl?: string | null;
  roles?: string[];
};

export function fetchMyAccount(options?: { redirectOnAuthFailure?: boolean }) {
  return apiFetch<AccountProfile>("/api/v1/account", {}, true, {
    redirectOnAuthFailure: options?.redirectOnAuthFailure ?? true,
  });
}

export function updateMyAccount(body: {
  firstName: string;
  lastName: string;
  phone?: string;
  email: string;
}) {
  return apiFetch<AccountProfile>("/api/v1/account", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function changeMyPassword(currentPassword: string, newPassword: string) {
  return apiFetch<void>("/api/v1/account/password", {
    method: "PUT",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function uploadMyProfilePicture(file: File): Promise<void> {
  const form = new FormData();
  form.append("file", file);
  // Renouvellement silencieux + rejeu sur 401 (comme apiFetch).
  const res = await authorizedFetch("/api/v1/account/picture", {
    method: "POST",
    body: form,
  });
  // Même traitement que apiFetch (401, compte bloqué 403 AUTH_002/AUTH_003, message du back).
  if (!res.ok) await throwApiError(res);
  if (res.status === 204) return;
  const text = await res.text();
  if (text?.trim()) {
    unwrapApiData(JSON.parse(text));
  }
}

export type { AdminUserDetail };
