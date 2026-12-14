import { fetchHeroSlides } from "../api/client";
import { HERO_SLIDES } from "../data/hero-slides";
import type { HeroSlide } from "../types/hero-slide";

const CACHE_KEY = "ff-hero-slides-cache";

/**
 * Последние загруженные с API слайды кэшируются в localStorage, чтобы при
 * первом рендере (до ответа API) показывать реальные текущие слайды, а не
 * общую заглушку HERO_SLIDES — иначе при жёстком обновлении страницы на
 * секунду мелькали "старые" фото-плейсхолдеры, пока не подгрузятся настоящие.
 */
export function getCachedHeroSlides(): HeroSlide[] {
  // Самые свежие слайды кладёт в HTML сервер (seo.php, только на главной) —
  // тогда первый рендер сразу с нужной картинкой, которую уже предзагрузил <link rel=preload>.
  const inline = (window as unknown as { __FF_HERO_SLIDES__?: unknown }).__FF_HERO_SLIDES__;
  if (Array.isArray(inline) && inline.length > 0) return inline as HeroSlide[];
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return HERO_SLIDES;
    const parsed = JSON.parse(raw) as HeroSlide[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : HERO_SLIDES;
  } catch {
    return HERO_SLIDES;
  }
}

function cacheHeroSlides(slides: HeroSlide[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(slides));
  } catch {
    // localStorage недоступен (приватный режим и т.п.) — не критично
  }
}

/** Сырые пути из API; URL собираются при рендере (publicAssetUrl). */
export async function loadHeroSlides(): Promise<HeroSlide[]> {
  try {
    const data = await fetchHeroSlides();
    const slides = data.slides.length === 0 ? HERO_SLIDES : data.slides;
    cacheHeroSlides(slides);
    return slides;
  } catch {
    return getCachedHeroSlides();
  }
}
