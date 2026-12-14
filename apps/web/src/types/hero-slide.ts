/** Баннер главной — управление из админки / API */
export type HeroSlide = {
  id: string;
  title: string;
  subtitle?: string;
  /** ПК-версия баннера */
  imageDesktopUrl?: string | null;
  /** Мобильная версия баннера */
  imageMobileUrl?: string | null;
  /** Fallback для старых данных */
  imageUrl?: string;
  accent: string;
  link?: string;
  /** Страница акции: /promo/:id */
  hasPage?: boolean;
  pageContent?: string;
  sort?: number;
};

export type HeroSlideInput = Pick<
  HeroSlide,
  "title" | "subtitle" | "accent" | "link" | "hasPage" | "pageContent"
>;

export type HeroImageVariant = "desktop" | "mobile";
