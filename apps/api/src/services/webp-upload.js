import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import sharp from "sharp";

/**
 * Сохраняет буфер как WebP по абсолютному пути.
 * @param {{ buffer: Buffer, absolutePath: string, quality?: number }} input
 */
export async function saveWebpFile({ buffer, absolutePath, quality = 85 }) {
  mkdirSync(dirname(absolutePath), { recursive: true });
  await sharp(buffer).rotate().webp({ quality }).toFile(absolutePath);
}
