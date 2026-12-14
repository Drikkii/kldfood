import type { ModifierGroup } from "../types/catalog";

const ADDON_IMAGE_URL =
  "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=300&q=80";

/** Общий набор добавок для шаурмы и дёнера (как на GitHub Pages). */
export const PRODUCT_EXTRAS_MODIFIER_GROUP: ModifierGroup = {
  id: "extras",
  name: "Добавки",
  minPick: 0,
  maxPick: 20,
  modifiers: [
    {
      id: "extra-chicken",
      name: "Курица",
      price: 90,
      weightGrams: 50,
      imageUrl: ADDON_IMAGE_URL,
      maxQuantity: 3,
    },
    {
      id: "extra-beef",
      name: "Говядина",
      price: 110,
      weightGrams: 50,
      imageUrl: ADDON_IMAGE_URL,
      maxQuantity: 3,
    },
    {
      id: "extra-cheese",
      name: "Сыр",
      price: 40,
      weightGrams: 30,
      imageUrl: ADDON_IMAGE_URL,
      maxQuantity: 3,
    },
    {
      id: "extra-carrot",
      name: "Морковь по-корейски",
      price: 20,
      weightGrams: 30,
      imageUrl: ADDON_IMAGE_URL,
      maxQuantity: 3,
    },
    {
      id: "extra-fries",
      name: "Картошка",
      price: 40,
      weightGrams: 30,
      imageUrl: ADDON_IMAGE_URL,
      maxQuantity: 3,
    },
    {
      id: "extra-jalapeno",
      name: "Перчик халапеньо",
      price: 30,
      weightGrams: 20,
      imageUrl: ADDON_IMAGE_URL,
      maxQuantity: 3,
    },
    {
      id: "extra-sauce",
      name: "Соус",
      price: 30,
      weightGrams: 50,
      imageUrl: ADDON_IMAGE_URL,
      maxQuantity: 3,
    },
    {
      id: "extra-pickle",
      name: "Огурец маринованый",
      price: 15,
      weightGrams: 30,
      imageUrl: ADDON_IMAGE_URL,
      maxQuantity: 3,
    },
  ],
};
