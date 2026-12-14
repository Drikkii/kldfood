import { lazy } from "react";

/**
 * Части, которые не нужны для первого экрана, — отдельными чанками (2026-11-27, скорость на мобилке).
 * Грузятся при первом открытии окна / после отрисовки страницы.
 */
export const LazyProductOptionsModal = lazy(() =>
  import("./ProductOptionsModal2").then((m) => ({ default: m.ProductOptionsModal })),
);
export const LazyLocationPromptModal = lazy(() =>
  import("./LocationPromptModal2").then((m) => ({ default: m.LocationPromptModal })),
);
export const LazyCookieConsentBanner = lazy(() =>
  import("./CookieConsentBanner2").then((m) => ({ default: m.CookieConsentBanner })),
);
