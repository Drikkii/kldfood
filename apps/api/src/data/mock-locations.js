/**
 * Точки FIRE FOOD, Калининград. Пока одна — ТРЦ «Европа» (iiko-id из npm run iiko:check, 2026-12-13).
 * Адрес, часы и наличие доставки — уточнить у клиента. Заглушки Ленинский/Московский/Северный убраны 2026-12-13.
 * @typedef {{ id: string, name: string, address: string, city: string, iikoOrganizationId: string | null, iikoTerminalGroupId: string | null, pickup: boolean, delivery: boolean, workHours: string }} Location
 */

/** @type {Location[]} */
export const mockLocations = [
  {
    id: "kgd-europa",
    name: "FIRE FOOD · ТРЦ Европа",
    address: "ул. Театральная, 30, ТРЦ «Европа»",
    city: "Калининград",
    iikoOrganizationId: "00000000-0000-0000-0000-000000000001",
    iikoTerminalGroupId: "00000000-0000-0000-0000-000000000002",
    pickup: true,
    delivery: false,
    workHours: "10:00–22:00",
  },
];
