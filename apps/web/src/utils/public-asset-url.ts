/** Путь из API (`images/hero/...`) → URL с учётом BASE_URL (GitHub Pages / Beget). */
export function publicAssetUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const base = import.meta.env.BASE_URL;
  if (base !== "/" && path.startsWith(base)) return path;
  const normalized = path.startsWith("/") ? path.slice(1) : path;
  return `${base}${normalized}`;
}

export function heroSlideDesktopUrl(slide: {
  imageDesktopUrl?: string | null;
  imageUrl?: string;
}): string | undefined {
  return publicAssetUrl(slide.imageDesktopUrl ?? slide.imageUrl);
}

export function heroSlideMobileUrl(slide: {
  imageMobileUrl?: string | null;
}): string | undefined {
  return publicAssetUrl(slide.imageMobileUrl ?? undefined);
}

/** @deprecated Используйте heroSlideDesktopUrl / heroSlideMobileUrl + CSS media queries */
export function heroSlideImageUrl(
  slide: { imageDesktopUrl?: string | null; imageMobileUrl?: string | null; imageUrl?: string },
  isMobile: boolean,
): string | undefined {
  const path = isMobile
    ? slide.imageMobileUrl ?? slide.imageDesktopUrl ?? slide.imageUrl
    : slide.imageDesktopUrl ?? slide.imageUrl ?? slide.imageMobileUrl;
  return publicAssetUrl(path);
}
