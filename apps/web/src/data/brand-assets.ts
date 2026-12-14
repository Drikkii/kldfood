/** Пути к бренд-ассетам из public/ (учитывают VITE_BASE_PATH для GitHub Pages) */
export const BRAND_LOGO_URL = `${import.meta.env.BASE_URL}images/logodevil.png`;
export const SHAWERMA_ICON_URL = `${import.meta.env.BASE_URL}images/shaverma-lun.webp`;
export const DONER_ICON_URL = `${import.meta.env.BASE_URL}images/dener-lun.webp`;
export const SOSISKA_ICON_URL = `${import.meta.env.BASE_URL}images/sosiges.webp`;
export const SOSISKA_2_ICON_URL = `${import.meta.env.BASE_URL}images/sosiges2.webp`;
export const VEGAN_ICON_URL = `${import.meta.env.BASE_URL}images/vegan.webp`;

export const VEGAN_PRODUCT_IDS = new Set(["doner-vegan", "shawarma-vegan"]);

export function isVeganProduct(productId: string): boolean {
  return VEGAN_PRODUCT_IDS.has(productId);
}

export const FAVICON_BASE = `${import.meta.env.BASE_URL}favicon/`;

export const PRODUCT_IMAGE_BASE = `${import.meta.env.BASE_URL}images/products/`;
