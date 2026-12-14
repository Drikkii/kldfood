import { mkdirSync } from "node:fs";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { saveWebpFile } from "./webp-upload.js";
import { heroImagesDir } from "../paths.js";
import { updateHeroSlide } from "./hero-slides-store.js";

const IMAGE_VARIANTS = new Set(["desktop", "mobile"]);

export function isHeroImageVariant(value) {
  return IMAGE_VARIANTS.has(value);
}

/**
 * Конвертирует загруженное фото в WebP и сохраняет в public/images/hero.
 * @param {{ slideId: string, variant: "desktop" | "mobile", buffer: Buffer }} input
 */
export async function saveHeroSlideImage({ slideId, variant, buffer }) {
  mkdirSync(heroImagesDir, { recursive: true });

  const fileName = `${slideId}-${variant}.webp`;
  const absolutePath = join(heroImagesDir, fileName);
  // Версия в query — иначе браузер отдаёт старую картинку из кэша по тому же URL при замене.
  const relativePath = `images/hero/${fileName}?v=${Date.now()}`;

  await saveWebpFile({ buffer, absolutePath });

  const patch =
    variant === "desktop"
      ? { imageDesktopUrl: relativePath }
      : { imageMobileUrl: relativePath };

  const slide = updateHeroSlide(slideId, patch);
  if (!slide) {
    await unlink(absolutePath).catch(() => {});
    return null;
  }

  return { slide, imageUrl: relativePath };
}

/** Удаляет webp-файлы слайда из uploads (brand jpg не трогаем). */
export async function deleteHeroSlideImages(slideId) {
  await Promise.all(
    ["desktop", "mobile"].map(async (variant) => {
      const absolutePath = join(heroImagesDir, `${slideId}-${variant}.webp`);
      await unlink(absolutePath).catch(() => {});
    }),
  );
}
