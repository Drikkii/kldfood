import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { heroSlidesDataPath } from "../paths.js";

function readStore() {
  const raw = readFileSync(heroSlidesDataPath, "utf8");
  return JSON.parse(raw);
}

function writeStore(data) {
  writeFileSync(heroSlidesDataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

export function listHeroSlides() {
  const { slides } = readStore();
  return [...slides].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
}

export function getHeroSlide(id) {
  return listHeroSlides().find((s) => s.id === id) ?? null;
}

export function createHeroSlide(input) {
  const store = readStore();
  const maxSort = store.slides.reduce((max, s) => Math.max(max, s.sort ?? 0), -1);
  const slide = {
    id: `slide-${randomUUID().slice(0, 8)}`,
    title: input.title?.trim() || "Новый слайд",
    subtitle: input.subtitle?.trim() || "",
    imageDesktopUrl: null,
    imageMobileUrl: null,
    accent: input.accent?.trim() || "#ffcc00",
    link: input.link?.trim() || "",
    hasPage: Boolean(input.hasPage),
    pageContent: input.pageContent?.trim() || "",
    sort: maxSort + 1,
  };
  store.slides.push(slide);
  writeStore(store);
  return slide;
}

export function updateHeroSlide(id, patch) {
  const store = readStore();
  const index = store.slides.findIndex((s) => s.id === id);
  if (index < 0) return null;

  const current = store.slides[index];
  const next = {
    ...current,
    ...(patch.title !== undefined ? { title: String(patch.title).trim() } : {}),
    ...(patch.subtitle !== undefined ? { subtitle: String(patch.subtitle).trim() } : {}),
    ...(patch.accent !== undefined ? { accent: String(patch.accent).trim() || current.accent } : {}),
    ...(patch.link !== undefined ? { link: String(patch.link).trim() } : {}),
    ...(patch.hasPage !== undefined ? { hasPage: Boolean(patch.hasPage) } : {}),
    ...(patch.pageContent !== undefined ? { pageContent: String(patch.pageContent) } : {}),
    ...(patch.sort !== undefined ? { sort: Number(patch.sort) } : {}),
    ...(patch.imageDesktopUrl !== undefined ? { imageDesktopUrl: patch.imageDesktopUrl } : {}),
    ...(patch.imageMobileUrl !== undefined ? { imageMobileUrl: patch.imageMobileUrl } : {}),
  };

  store.slides[index] = next;
  writeStore(store);
  return next;
}

export function deleteHeroSlide(id) {
  const store = readStore();
  const index = store.slides.findIndex((s) => s.id === id);
  if (index < 0) return null;
  const [removed] = store.slides.splice(index, 1);
  writeStore(store);
  return removed;
}

/**
 * @param {string[]} orderedIds — id слайдов в новом порядке
 * @returns {object[] | null}
 */
export function reorderHeroSlides(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return null;

  const store = readStore();
  const byId = new Map(store.slides.map((s) => [s.id, s]));
  if (orderedIds.length !== byId.size) return null;

  const seen = new Set();
  const reordered = [];

  for (const id of orderedIds) {
    if (typeof id !== "string" || seen.has(id) || !byId.has(id)) return null;
    seen.add(id);
    reordered.push(byId.get(id));
  }

  reordered.forEach((slide, index) => {
    slide.sort = index;
  });

  store.slides = reordered;
  writeStore(store);
  return listHeroSlides();
}
