import type { Location } from "../types/catalog";

/** Точки — совпадают с API, для офлайна / GitHub Pages. Пока одна (2026-12-13). */
export const FALLBACK_LOCATIONS: Location[] = [
  {
    id: "kgd-europa",
    name: "FIRE FOOD · ТРЦ Европа",
    address: "ул. Театральная, 30, ТРЦ «Европа»",
    city: "Калининград",
    pickup: true,
    delivery: false,
    workHours: "10:00–22:00",
  },
];
