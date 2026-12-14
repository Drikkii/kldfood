import type { HeroSlide } from "../types/hero-slide";

/** URL страницы акции/прomo для слайда с включённой галочкой. */
export function heroSlidePromoPath(slideId: string): string {
  return `/promo/${slideId}`;
}

/** Куда ведёт клик по слайду в карусели. */
export function heroSlideLink(slide: HeroSlide): string | null {
  if (slide.hasPage) return heroSlidePromoPath(slide.id);
  const link = slide.link?.trim();
  return link || null;
}
