import { fetchHeroSlidePage } from "../api/client";
import type { HeroSlide } from "../types/hero-slide";

export async function loadHeroSlidePage(slideId: string): Promise<HeroSlide | null> {
  try {
    const data = await fetchHeroSlidePage(slideId);
    return data.slide;
  } catch {
    return null;
  }
}
