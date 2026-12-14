import type { HeroSlide } from "../types/hero-slide";

/**
 * Fallback на самый первый визит, если ещё нет кэша (см. load-hero-slides.ts)
 * и API недоступен. НАМЕРЕННО без картинки — раньше здесь стояло фото с
 * вакансий (brand-recruitment), и при холодном кэше (совсем первый заход,
 * либо очищенный кеш браузера) на долю секунды показывалось это чужое по
 * смыслу фото, пока не подгрузятся настоящие слайды с API. Без imageUrl
 * рендерится нейтральный фирменный градиент (см. SlideCard/fallbackGradient
 * в HeroSlider) — место под слайдер зарезервировано (не скачет вёрстка), но
 * не мелькает конкретное неправильное изображение.
 */
export const HERO_SLIDES: HeroSlide[] = [
  {
    id: "slide-1",
    title: "",
    subtitle: "",
    imageDesktopUrl: "",
    imageMobileUrl: "",
    accent: "#ffd700",
    link: "",
  },
];
