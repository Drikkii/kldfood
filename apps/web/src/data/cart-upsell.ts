/**
 * Допродажи в корзине / оформлении заказа («Рекомендуем попробовать»).
 * Порядок блоков зависит от корзины — логика в components/CartUpsell.tsx (buildUpsellSections):
 *  - в корзине есть основное блюдо → напитки и закуски первыми, потом соусы;
 *  - основного нет → сначала «Основное» (по паре позиций шаурмы/денера и сосиска), потом остальное;
 *  - напитка в корзине нет → напитки всегда предлагаются среди первых; есть → уходят в конец.
 */
export type CartUpsellSectionConfig = {
  id: string;
  title: string;
  categoryIds: string[];
};

/** Основные блюда: сколько позиций каждой категории показывать, если основного в корзине нет. */
export const UPSELL_MAIN_PICKS: { categoryId: string; count: number }[] = [
  { categoryId: "cat-shawarma", count: 2 },
  { categoryId: "cat-doner", count: 2 },
  { categoryId: "cat-lavash-dogs", count: 1 },
];

export const UPSELL_MAIN_SECTION_TITLE = "Основное";
export const UPSELL_DRINKS_CATEGORY_ID = "cat-drinks";

export const CART_UPSELL_SECTIONS: CartUpsellSectionConfig[] = [
  { id: "cat-drinks", title: "Напитки", categoryIds: ["cat-drinks"] },
  { id: "cat-potato", title: "Закуски", categoryIds: ["cat-potato"] },
  { id: "cat-sauces", title: "Соусы", categoryIds: ["cat-sauces"] },
];
