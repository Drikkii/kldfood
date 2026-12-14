import type { MenuProduct } from "../types/catalog";
import { categoryImageUrl } from "./placeholder-images";

export const CATEGORY_TILE_ACCENTS: Record<string, string> = {
  "cat-shawarma": "#1a1a1a",
  "cat-doner": "#242424",
  "cat-lavash-dogs": "#222222",
  "cat-potato": "#1e1e1e",
  "cat-sauces": "#282828",
  "cat-drinks": "#1a1a1a",
  "cat-spoons": "#2a2a2a",
  "cat-napkins": "#303030",
};

export function categoryTileAccent(categoryId: string): string {
  return CATEGORY_TILE_ACCENTS[categoryId] ?? "#1a1a1a";
}

export function categoryTileImage(categoryId: string, imageUrl?: string | null): string {
  return categoryImageUrl(categoryId, imageUrl);
}
