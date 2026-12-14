export type AboutStat = {
  id: string;
  value: string;
  label: string;
};

export type AboutValue = {
  id: "fire" | "fresh" | "fast" | "honest";
  title: string;
  description: string;
};

export const ABOUT_CITY = "Калининград";

export const ABOUT_STATS: AboutStat[] = [
  { id: "points", value: "3", label: "точки в Калининграде" },
  { id: "menu", value: "20+", label: "видов шаурмы и денера" },
  { id: "hours", value: "10:00–23:00", label: "работаем каждый день" },
  { id: "fire", value: "0%", label: "заморозки — только открытый огонь" },
];

export const ABOUT_VALUES: AboutValue[] = [
  {
    id: "fire",
    title: "Готовим на огне",
    description:
      "Мясо жарится на открытом огне, а не томится на плоском гриле под крышкой — отсюда и вкус, и название FIRE FOOD.",
  },
  {
    id: "fresh",
    title: "Свежее каждый день",
    description:
      "Овощи и лаваш привозим с утра, соусы готовим на месте. Ничего не лежит на кухне вторые сутки.",
  },
  {
    id: "fast",
    title: "Быстро, но без спешки",
    description:
      "Заказ на самовывоз собирают за 5–7 минут, доставка по городу — в среднем за 40. Быстро не значит абы как.",
  },
  {
    id: "honest",
    title: "Честный состав",
    description:
      "В описании каждого блюда — реальный состав и вес, без «примерно» и мелкого шрифта.",
  },
];
