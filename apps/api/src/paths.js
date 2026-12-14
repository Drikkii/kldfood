import "dotenv/config";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

function resolveApiSrcDir() {
  if (process.env.KLDFOOD_ROOT) {
    return join(process.env.KLDFOOD_ROOT, "src");
  }
  if (typeof __dirname !== "undefined") {
    return join(__dirname, "src");
  }
  return dirname(fileURLToPath(import.meta.url));
}

const apiSrcDir = resolveApiSrcDir();

/** Корень монорепо `kldfood/` (или каталог деплоя API на сервере) */
export const repoRoot = process.env.KLDFOOD_ROOT
  ? process.env.KLDFOOD_ROOT
  : join(apiSrcDir, "../../..");

const dataDir = process.env.API_DATA_DIR ?? join(repoRoot, "apps/api/data");
const webPublicDir = process.env.WEB_PUBLIC_DIR ?? join(repoRoot, "apps/web/public");

export const heroSlidesDataPath =
  process.env.HERO_SLIDES_DATA_PATH ?? join(dataDir, "hero-slides.json");

export const menuSeedDataPath =
  process.env.MENU_SEED_DATA_PATH ?? join(dataDir, "menu-seed.json");

export const reviewsDataPath =
  process.env.REVIEWS_DATA_PATH ?? join(dataDir, "reviews.json");

export const vacanciesDataPath =
  process.env.VACANCIES_DATA_PATH ?? join(dataDir, "vacancies.json");

export const privacyPolicyDataPath =
  process.env.PRIVACY_POLICY_DATA_PATH ?? join(dataDir, "privacy-policy.json");

export const adminUsersDataPath =
  process.env.ADMIN_USERS_DATA_PATH ?? join(dataDir, "admin-users.json");

/** Картинки отдаются статикой сайта (public_html на Beget) */
export const heroImagesDir = join(webPublicDir, "images/hero");
export const categoryImagesDir = join(webPublicDir, "images/categories");
export const productImagesDir = join(webPublicDir, "images/products");
export const modifierImagesDir = join(webPublicDir, "images/modifiers");
export const removableImagesDir = join(webPublicDir, "images/removables");
/** PDF политики конфиденциальности — тоже статика сайта */
export const docsDir = join(webPublicDir, "docs");
