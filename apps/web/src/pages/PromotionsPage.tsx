import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { HeroSlide } from "../types/hero-slide";
import { heroSlideDesktopUrl } from "../utils/public-asset-url";
import { loadHeroSlides } from "../utils/load-hero-slides";

export function PromotionsPage() {
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void loadHeroSlides()
      .then(setSlides)
      .finally(() => setLoading(false));
  }, []);

  const promos = slides.filter((slide) => slide.hasPage);

  return (
    <div className="promotions-page">
      <nav className="promotions-page__crumbs" aria-label="Навигация">
        <Link to="/">Главная</Link>
        <span aria-hidden="true">/</span>
        <span>Акции</span>
      </nav>

      <header className="promotions-page__head">
        <h1 className="promotions-page__title">Акции</h1>
        <p className="promotions-page__lead">
          Мы всегда рады предложить интересные акции и выгодные предложения FIRE FOOD.
        </p>
        <p className="promotions-page__note">Акции не суммируются между собой.</p>
      </header>

      {loading ? <p className="admin-page__loading">Загрузка…</p> : null}

      {!loading && promos.length === 0 ? (
        <div className="promotions-page__empty">
          <p>Сейчас активных акций нет — загляните чуть позже.</p>
          <Link to="/" className="not-found-page__cta">
            Перейти в меню
          </Link>
        </div>
      ) : null}

      <div className="promotions-page__grid">
        {promos.map((slide) => {
          const image = heroSlideDesktopUrl(slide);
          return (
            <Link key={slide.id} to={`/promo/${slide.id}`} className="promo-card">
              <span
                className="promo-card__media"
                style={image ? { backgroundImage: `url(${image})` } : { background: slide.accent }}
                aria-hidden="true"
              />
              <span className="promo-card__body">
                <span className="promo-card__title">{slide.title}</span>
                {slide.subtitle ? <span className="promo-card__subtitle">{slide.subtitle}</span> : null}
                <span className="promo-card__cta">Подробнее →</span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
