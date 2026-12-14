export const CATALOG_IMAGE_SPECS = {
  category: {
    label: "Фото категории",
    width: 800,
    height: 800,
    ratio: "1:1",
    formats: "JPG, PNG, WebP",
    maxWeight: "до 12 МБ",
    note: "Квадратная плитка в левом меню.",
  },
  product: {
    label: "Фото товара",
    width: 1200,
    height: 800,
    ratio: "3:2",
    formats: "JPG, PNG, WebP",
    maxWeight: "до 12 МБ",
    note: "Широкий прямоугольник в верхней части карточки — важное по центру.",
  },
  modifier: {
    label: "Фото добавки",
    width: 400,
    height: 400,
    ratio: "1:1",
    formats: "JPG, PNG, WebP",
    maxWeight: "до 12 МБ",
    note: "Маленькая квадратная иконка добавки в окне выбора товара.",
  },
  removable: {
    label: "Фото ингредиента",
    width: 400,
    height: 400,
    ratio: "1:1",
    formats: "JPG, PNG, WebP",
    maxWeight: "до 12 МБ",
    note: "Маленькая квадратная иконка убираемого ингредиента в окне выбора товара.",
  },
} as const;

export type CatalogImageSpec = (typeof CATALOG_IMAGE_SPECS)[keyof typeof CATALOG_IMAGE_SPECS];

export function catalogImageSpecLabel(spec: CatalogImageSpec): string {
  return `Идеальный размер: ${spec.width} × ${spec.height} px (${spec.ratio})`;
}

export function catalogImageSpecFormats(spec: CatalogImageSpec): string {
  return `${spec.formats} · ${spec.maxWeight} · сохранится как WebP`;
}