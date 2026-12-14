import type { HeroSlide } from "../types/hero-slide";
import { heroSlideDesktopUrl, heroSlideMobileUrl } from "../utils/public-asset-url";

type HeroSlideBannerProps = {
  slide: HeroSlide;
  className?: string;
  /** Полноширинный баннер на странице акции (без скруглений карусели) */
  variant?: "carousel" | "page";
};

export function HeroSlideBanner({ slide, className = "", variant = "carousel" }: HeroSlideBannerProps) {
  const desktopUrl = heroSlideDesktopUrl(slide);
  const mobileUrl = heroSlideMobileUrl(slide);
  const hasMobileImage = Boolean(mobileUrl);
  const hasAnyImage = Boolean(desktopUrl || mobileUrl);
  const fallbackGradient = `linear-gradient(135deg, ${slide.accent} 0%, color-mix(in srgb, ${slide.accent} 55%, #000) 100%)`;

  return (
    <article
      className={`hero-slide-banner hero-slide-banner--${variant}${hasMobileImage ? " hero-slide-banner--has-mobile" : ""}${className ? ` ${className}` : ""}`}
    >
      {desktopUrl ? (
        <div
          className="hero-slide-banner__media hero-slide-banner__media--desktop"
          style={{ backgroundImage: `url(${desktopUrl})` }}
          aria-hidden="true"
        />
      ) : null}
      {mobileUrl ? (
        <div
          className="hero-slide-banner__media hero-slide-banner__media--mobile"
          style={{ backgroundImage: `url(${mobileUrl})` }}
          aria-hidden="true"
        />
      ) : null}
      {!hasAnyImage ? (
        <div
          className="hero-slide-banner__media hero-slide-banner__media--fallback"
          style={{ background: fallbackGradient }}
          aria-hidden="true"
        />
      ) : null}
      <div className="hero-slide-banner__overlay" />
      <div className="hero-slide-banner__copy">
        {slide.title ? <h1 className="hero-slide-banner__title">{slide.title}</h1> : null}
        {slide.subtitle ? <p className="hero-slide-banner__subtitle">{slide.subtitle}</p> : null}
      </div>
    </article>
  );
}
