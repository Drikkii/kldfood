import type { HeroImageVariant, HeroSlide, HeroSlideInput } from "../types/hero-slide";
import type { Review } from "../types/review";
import type { AdminPermission, AdminUser } from "../types/admin-auth";

const base = import.meta.env.VITE_API_URL ?? "";

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = base ? `${base}${path}` : path;
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, { ...init, headers, credentials: "include" });
  if (!res.ok) {
    if (res.status === 401) {
      window.dispatchEvent(new Event("admin-session-expired"));
    }
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export function adminLogin(username: string, password: string) {
  return adminFetch<{ user: AdminUser }>("/api/admin/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export function adminLogout() {
  return adminFetch<{ ok: boolean }>("/api/admin/auth/logout", { method: "POST" });
}

export function adminMe() {
  return adminFetch<{ user: AdminUser }>("/api/admin/auth/me");
}

export function adminChangePassword(currentPassword: string, newPassword: string) {
  return adminFetch<{ ok: boolean }>("/api/admin/auth/password", {
    method: "PATCH",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export function adminListUsers() {
  return adminFetch<{ users: AdminUser[]; permissions: AdminPermission[] }>("/api/admin/users");
}

export function adminCreateUser(input: { username: string; password: string; permissions: AdminPermission[] }) {
  return adminFetch<{ user: AdminUser }>("/api/admin/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function adminSetUserPassword(id: string, newPassword: string) {
  return adminFetch<{ ok: boolean }>(`/api/admin/users/${id}/password`, {
    method: "PATCH",
    body: JSON.stringify({ newPassword }),
  });
}

export function adminSetUserPermissions(id: string, permissions: AdminPermission[]) {
  return adminFetch<{ user: AdminUser }>(`/api/admin/users/${id}/permissions`, {
    method: "PATCH",
    body: JSON.stringify({ permissions }),
  });
}

export function adminDeleteUser(id: string) {
  return adminFetch<{ ok: boolean; user: AdminUser }>(`/api/admin/users/${id}`, {
    method: "DELETE",
  });
}

export function adminFetchHeroSlides() {
  return adminFetch<{ slides: HeroSlide[] }>("/api/admin/hero-slides");
}

export function adminCreateHeroSlide(input: Partial<HeroSlideInput> = {}) {
  return adminFetch<{ slide: HeroSlide }>("/api/admin/hero-slides", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function adminUpdateHeroSlide(id: string, patch: Partial<HeroSlideInput>) {
  return adminFetch<{ slide: HeroSlide }>(`/api/admin/hero-slides/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}

export function adminDeleteHeroSlide(id: string) {
  return adminFetch<{ ok: boolean; slide: HeroSlide }>(`/api/admin/hero-slides/${id}`, {
    method: "DELETE",
  });
}

export function adminReorderHeroSlides(order: string[]) {
  return adminFetch<{ slides: HeroSlide[] }>("/api/admin/hero-slides/reorder", {
    method: "PUT",
    body: JSON.stringify({ order }),
  });
}

export function adminUploadHeroSlideImage(id: string, variant: HeroImageVariant, file: File) {
  const body = new FormData();
  body.append("file", file);
  body.append("variant", variant);
  return adminFetch<{ slide: HeroSlide; imageUrl: string }>(`/api/admin/hero-slides/${id}/image`, {
    method: "POST",
    body,
  });
}

export function adminFetchReviews() {
  return adminFetch<{ reviews: Review[] }>("/api/admin/reviews");
}

export function adminPublishReview(id: string) {
  return adminFetch<{ review: Review }>(`/api/admin/reviews/${id}/publish`, {
    method: "PUT",
  });
}

export function adminDeleteReview(id: string) {
  return adminFetch<{ ok: boolean; review: Review }>(`/api/admin/reviews/${id}`, {
    method: "DELETE",
  });
}

export function adminFetchVacancies() {
  return adminFetch<{ vacancies: import("../types/career").CareerVacancy[] }>("/api/admin/vacancies");
}

export function adminCreateVacancy(input: import("../types/career").CareerVacancyInput = {}) {
  return adminFetch<{ vacancy: import("../types/career").CareerVacancy }>("/api/admin/vacancies", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function adminUpdateVacancy(
  id: string,
  patch: import("../types/career").CareerVacancyInput,
) {
  return adminFetch<{ vacancy: import("../types/career").CareerVacancy }>(`/api/admin/vacancies/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}

export function adminDeleteVacancy(id: string) {
  return adminFetch<{ ok: boolean; vacancy: import("../types/career").CareerVacancy }>(
    `/api/admin/vacancies/${id}`,
    { method: "DELETE" },
  );
}

export function adminReorderVacancies(order: string[]) {
  return adminFetch<{ vacancies: import("../types/career").CareerVacancy[] }>(
    "/api/admin/vacancies/reorder",
    {
      method: "PUT",
      body: JSON.stringify({ order }),
    },
  );
}

export function adminFetchPrivacyPolicy() {
  return adminFetch<{ policy: import("../data/privacy-policy").PrivacyPolicy }>("/api/admin/privacy-policy");
}

export function adminUpdatePrivacyPolicy(input: {
  edition: string;
  documents: import("../data/privacy-policy").PolicyDocument[];
}) {
  return adminFetch<{ policy: import("../data/privacy-policy").PrivacyPolicy }>("/api/admin/privacy-policy", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function adminUploadPrivacyPolicyPdf(file: File) {
  const body = new FormData();
  body.append("file", file);
  return adminFetch<{ policy: import("../data/privacy-policy").PrivacyPolicy }>("/api/admin/privacy-policy/pdf", {
    method: "POST",
    body,
  });
}
