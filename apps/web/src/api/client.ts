const base = import.meta.env.VITE_API_URL ?? "";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = base ? `${base}${path}` : path;
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; details?: unknown };
    // status и тело ответа — чтобы оформление могло разобрать 409 prices_changed (2026-12-14)
    throw Object.assign(new Error(err.error ?? res.statusText), { status: res.status, data: err });
  }
  return res.json() as Promise<T>;
}

export function fetchLocations() {
  return apiFetch<{ locations: import("./types/catalog").Location[] }>("/api/locations");
}

export function fetchMenu(locationId: string | null) {
  const q = locationId ? `?locationId=${encodeURIComponent(locationId)}` : "";
  return apiFetch<{
    categories: import("./types/catalog").MenuCategory[];
    products: import("./types/catalog").MenuProduct[];
  }>(`/api/menu${q}`);
}

export function createOrder(body: Record<string, unknown>) {
  return apiFetch<{
    order: { id: string; status: string; fulfillment: string; amountRub?: number };
    payment: { confirmationUrl?: string; stub?: boolean };
  }>("/api/orders", { method: "POST", body: JSON.stringify(body) });
}

/** Цены корзины по текущему меню (заказ не создаётся), 2026-12-14. */
export type CartQuote = {
  lines: { index: number; ok: boolean; unitPrice?: number; lineTotal?: number; code?: string }[];
  amountRub: number;
};

export function quoteCart(body: { locationId: string; items: unknown[] }) {
  return apiFetch<CartQuote>("/api/orders/quote", { method: "POST", body: JSON.stringify(body) });
}

export function devConfirmPayment(orderId: string) {
  return apiFetch<{ order: Record<string, unknown>; result: Record<string, unknown> }>(
    `/api/orders/${orderId}/dev-confirm-payment`,
    { method: "POST", body: "{}" },
  );
}

export function fetchOrder(id: string) {
  return apiFetch<{ order: Record<string, unknown> }>(`/api/orders/${id}`);
}

export function fetchHeroSlides() {
  return apiFetch<{ slides: import("../types/hero-slide").HeroSlide[] }>("/api/hero-slides");
}

export function fetchReviews() {
  return apiFetch<{ reviews: import("../types/review").Review[] }>("/api/reviews");
}

export function fetchVacancies() {
  return apiFetch<{ vacancies: import("../types/career").CareerVacancy[] }>("/api/vacancies");
}

export function submitReview(input: import("../types/review").ReviewInput) {
  return apiFetch<{ ok: boolean; id: string }>("/api/reviews", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchHeroSlidePage(slideId: string) {
  return apiFetch<{ slide: import("../types/hero-slide").HeroSlide }>(
    `/api/hero-slides/${encodeURIComponent(slideId)}`,
  );
}

export function fetchPrivacyPolicy() {
  return apiFetch<{ policy: import("../data/privacy-policy").PrivacyPolicy }>("/api/privacy-policy");
}
