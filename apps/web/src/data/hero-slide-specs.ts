/** Рекомендуемые размеры фото для hero-слайдера (из CSS витрины + запас под Retina). */
export const HERO_SLIDE_IMAGE_SPECS = {
  desktop: {
    label: "ПК",
    width: 1920,
    height: 480,
    ratio: "4:1",
    formats: "JPG, PNG, WebP",
    maxWeight: "до 12 МБ",
    note: "На сайте слайд ~82% ширины экрана, высота до 320 px. Важное — по центру: края могут обрезаться (cover).",
  },
  mobile: {
    label: "Мобильная",
    width: 900,
    height: 500,
    ratio: "≈ 16:9",
    formats: "JPG, PNG, WebP",
    maxWeight: "до 12 МБ",
    note: "На телефоне слайд на всю ширину, высота 200–280 px. Держите текст и объект в центре кадра.",
  },
} as const;

export type HeroImageSpec = (typeof HERO_SLIDE_IMAGE_SPECS)[keyof typeof HERO_SLIDE_IMAGE_SPECS];

export function heroImageSpecLabel(spec: HeroImageSpec): string {
  return `Идеальный размер: ${spec.width} × ${spec.height} px (${spec.ratio})`;
}

export function heroImageSpecFormats(spec: HeroImageSpec): string {
  return `${spec.formats} · ${spec.maxWeight} · сохранится как WebP`;
}
