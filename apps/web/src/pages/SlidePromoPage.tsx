import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { HeroSlideBanner } from "../components/HeroSlideBanner";
import type { HeroSlide } from "../types/hero-slide";
import { loadHeroSlidePage } from "../utils/load-hero-slide-page";

export function SlidePromoPage() {
  const { slideId } = useParams<{ slideId: string }>();
  const [slide, setSlide] = useState<HeroSlide | null>(null);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slideId) {
      setMissing(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    loadHeroSlidePage(slideId)
      .then((data) => {
        if (!data) {
          setMissing(true);
          setSlide(null);
        } else {
          setMissing(false);
          setSlide(data);
        }
      })
      .finally(() => setLoading(false));
  }, [slideId]);

  if (!slideId || missing) {
    return <Navigate to="/" replace />;
  }

  if (loading || !slide) {
    return (
      <section className="slide-promo-page slide-promo-page--loading">
        <p className="slide-promo-page__loading">Загрузка…</p>
      </section>
    );
  }

  return (
    <article className="slide-promo-page">
      <div className="slide-promo-page__card">
        <HeroSlideBanner slide={slide} variant="page" />
        <div className="slide-promo-page__body">
          <div className="slide-promo-page__inner">
            {slide.pageContent?.trim() ? (
              <div className="slide-promo-page__text">{slide.pageContent}</div>
            ) : (
              <p className="slide-promo-page__empty">Описание скоро появится.</p>
            )}
            <Link to="/" className="slide-promo-page__cta">
              Перейти в меню
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
