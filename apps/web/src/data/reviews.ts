import type { Review } from "../types/review";

export type { Review };

/** Фолбэк, если API отзывов недоступен */
export const REVIEWS: Review[] = [
  {
    id: "review-1",
    author: "Екатерина",
    text: "Самая вкусная шаурма в городе! Специально ездим сюда из центра. Сегодня особенно сытная была и очень горячая. Спасибо ребятам за труд!",
    rating: 5,
    status: "published",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "review-2",
    author: "Алексей",
    text: "Брал микс мега — мяса много, соусы на выбор, всё аккуратно упаковано. Доставка приехала быстрее, чем обещали.",
    rating: 5,
    status: "published",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "review-3",
    author: "Марина",
    text: "Картошка по-деревенски — отдельная любовь. Самовывоз удобный, заказ готовили без очереди.",
    rating: 5,
    status: "published",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "review-4",
    author: "Дмитрий",
    text: "Заказываем в офис уже третий раз. Порции большие, цены нормальные. FIRE FOOD держит уровень.",
    rating: 5,
    status: "published",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "review-5",
    author: "Ольга",
    text: "Веган-шаурма приятно удивила — сытно и не пресно. Буду брать ещё.",
    rating: 4,
    status: "published",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "review-6",
    author: "Игорь",
    text: "Острый соус огонь, курица сочная. Единственное — хотелось бы чуть больше овощей, но в целом топ.",
    rating: 5,
    status: "published",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];
