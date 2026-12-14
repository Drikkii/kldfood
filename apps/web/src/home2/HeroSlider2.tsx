import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type RefObject,
  type TouchEvent,
  type TransitionEvent,
} from "react";
import { Link } from "react-router-dom";
import { HERO_SLIDES } from "../data/hero-slides";
import type { HeroSlide } from "../types/hero-slide";
import { heroSlideLink } from "../utils/hero-slide-link";
import { heroSlideDesktopUrl, heroSlideMobileUrl } from "../utils/public-asset-url";

const AUTOPLAY_MS = 10000;
const SLIDE_WIDTH_RATIO = 0.82;
const SLIDE_WIDTH_RATIO_MOBILE = 1;
const SLIDE_GAP_PX = 16;
const SLIDE_GAP_PX_MOBILE = 0;
const MOBILE_MAX_WIDTH = 900;
/** Не даём слайду расти шире рекомендованного разрешения фото — иначе оно размывается при апскейле. */
const SLIDE_MAX_WIDTH_PX = 1920;
const TRACK_TRANSITION_MS = 450;
const SWIPE_THRESHOLD_PX = 48;

type Metrics = {
  slideWidth: number;
  peek: number;
  slideGap: number;
  isMobile: boolean;
};

function useSliderMetrics(viewportRef: RefObject<HTMLDivElement | null>) {
  const [isMobile, setIsMobile] = useState(
    () => window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`).matches,
  );
  const [metrics, setMetrics] = useState<Metrics>({
    slideWidth: 0,
    peek: 0,
    slideGap: SLIDE_GAP_PX,
    isMobile,
  });

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
    const onMqChange = () => setIsMobile(mq.matches);
    mq.addEventListener("change", onMqChange);
    return () => mq.removeEventListener("change", onMqChange);
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const ratio = isMobile ? SLIDE_WIDTH_RATIO_MOBILE : SLIDE_WIDTH_RATIO;
    const gap = isMobile ? SLIDE_GAP_PX_MOBILE : SLIDE_GAP_PX;

    const update = () => {
      const width = el.clientWidth;
      const slideWidth = isMobile ? width * ratio : Math.min(width * ratio, SLIDE_MAX_WIDTH_PX);
      const peek = (width - slideWidth) / 2;
      setMetrics({ slideWidth, peek, slideGap: gap, isMobile });
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        update();
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [viewportRef, isMobile]);

  return metrics;
}

/**
 * true после полной загрузки страницы (+ небольшая пауза). Соседние слайды берут картинку
 * только после этого — чтобы на мобилке не отнимать канал у JS и первого слайда (2026-11-27).
 */
function usePageLoaded(): boolean {
  const [loaded, setLoaded] = useState(() => document.readyState === "complete");
  useEffect(() => {
    if (loaded) return;
    let timer = 0;
    const onLoad = () => {
      timer = window.setTimeout(() => setLoaded(true), 300);
    };
    window.addEventListener("load", onLoad, { once: true });
    return () => {
      window.removeEventListener("load", onLoad);
      window.clearTimeout(timer);
    };
  }, [loaded]);
  return loaded;
}

function SlideCard({
  slide,
  width,
  onPrev,
  onNext,
  showArrows,
  isPriority,
}: {
  slide: HeroSlide;
  width: number;
  onPrev: () => void;
  onNext: () => void;
  showArrows: boolean;
  isPriority: boolean;
}) {
  const desktopUrl = heroSlideDesktopUrl(slide);
  const mobileUrl = heroSlideMobileUrl(slide);
  const hasMobileImage = Boolean(mobileUrl);
  const hasAnyImage = Boolean(desktopUrl || mobileUrl);
  const fallbackGradient = `linear-gradient(135deg, ${slide.accent} 0%, color-mix(in srgb, ${slide.accent} 55%, #000) 100%)`;

  const style: CSSProperties = {
    ...(width > 0 ? { width: "100%" } : {}),
  };

  const shellStyle: CSSProperties = width > 0 ? { width } : {};
  const slideHref = heroSlideLink(slide);

  const stopNav = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };

  /* Настоящий <img> вместо background-image: у CSS-фона нет loading/
     fetchpriority — браузер не может найти его сканером препарсинга и не
     умеет отдать ему приоритет как LCP-ресурсу. Только первый (активный при
     заходе) слайд грузится eager+high — остальные вне экрана, им лучше
     lazy, чтобы не отнимать полосу у LCP-картинки. */
  const pageLoaded = usePageLoaded();
  const showImage = isPriority || pageLoaded;
  const loading = isPriority ? "eager" : "lazy";
  const fetchPriority = isPriority ? "high" : "auto";

  const slideBody = (
    <article
      className={`hero-slider__slide${hasMobileImage ? " hero-slider__slide--has-mobile" : ""}`}
      style={style}
    >
      {/* Один <picture>: браузер сам выбирает и качает ТОЛЬКО одну картинку —
          мобильную до 900px, десктопную шире (раньше телефон качал обе).
          900px — тот же брейкпоинт, что в preload из seo.php. */}
      {showImage && (desktopUrl || mobileUrl) ? (
        <picture className="hero-slider__slide-picture">
          {desktopUrl && mobileUrl ? (
            <source media="(max-width: 900px)" srcSet={mobileUrl} />
          ) : null}
          <img
            className="hero-slider__slide-media"
            src={desktopUrl || mobileUrl}
            alt=""
            loading={loading}
            fetchPriority={fetchPriority}
            decoding={isPriority ? "sync" : "async"}
          />
        </picture>
      ) : null}
      {!hasAnyImage || !showImage ? (
        <div
          className="hero-slider__slide-media hero-slider__slide-media--fallback"
          style={{ background: fallbackGradient }}
          aria-hidden="true"
        />
      ) : null}
      <div className="hero-slider__slide-overlay" />
      <div className="hero-slider__slide-copy">
        {slide.title ? <h2 className="hero-slider__slide-title">{slide.title}</h2> : null}
        {slide.subtitle ? <p className="hero-slider__slide-subtitle">{slide.subtitle}</p> : null}
      </div>
    </article>
  );

  return (
    <div className="hero-slider__slide-shell" style={shellStyle}>
      {showArrows ? (
        <>
          <button
            type="button"
            className="hero-slider__arrow hero-slider__arrow--prev"
            aria-label="Предыдущий слайд"
            onClick={(event) => {
              stopNav(event);
              onPrev();
            }}
          >
            <span aria-hidden="true" />
          </button>
          <button
            type="button"
            className="hero-slider__arrow hero-slider__arrow--next"
            aria-label="Следующий слайд"
            onClick={(event) => {
              stopNav(event);
              onNext();
            }}
          >
            <span aria-hidden="true" />
          </button>
        </>
      ) : null}

      {slideHref ? (
        <Link to={slideHref} className="hero-slider__slide-link" draggable={false}>
          {slideBody}
        </Link>
      ) : (
        slideBody
      )}
    </div>
  );
}

function positionToDotIndex(position: number, count: number) {
  if (position === 0) return count - 1;
  if (position > count) return 0;
  return position - 1;
}

export function HeroSlider({ slides = HERO_SLIDES }: { slides?: HeroSlide[] }) {
  const count = slides.length;
  const isLoop = count > 1;
  const viewportRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef(0);
  const isLockedRef = useRef(false);
  const snapTimerRef = useRef<number | null>(null);
  const { slideWidth, peek, slideGap, isMobile } = useSliderMetrics(viewportRef);
  const [position, setPosition] = useState(isLoop ? 1 : 0);
  const [animating, setAnimating] = useState(true);
  const [paused, setPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState(() => document.visibilityState === "hidden");
  const positionRef = useRef(position);

  positionRef.current = position;

  const clearSnapTimer = useCallback(() => {
    if (snapTimerRef.current != null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
  }, []);

  const unlockSlider = useCallback(() => {
    isLockedRef.current = false;
  }, []);

  const snapLoopClone = useCallback(() => {
    if (!isLoop) {
      unlockSlider();
      return;
    }
    const pos = positionRef.current;
    if (pos === count + 1) {
      setAnimating(false);
      setPosition(1);
      window.requestAnimationFrame(unlockSlider);
      return;
    }
    if (pos === 0) {
      setAnimating(false);
      setPosition(count);
      window.requestAnimationFrame(unlockSlider);
      return;
    }
    if (pos > count + 1 || pos < 0) {
      setAnimating(false);
      setPosition(Math.min(Math.max(pos, 1), count));
      window.requestAnimationFrame(unlockSlider);
      return;
    }
    unlockSlider();
  }, [count, isLoop, unlockSlider]);

  const loopSlides = useMemo(() => {
    if (!isLoop) return slides;
    return [slides[count - 1], ...slides, slides[0]];
  }, [slides, count, isLoop]);

  const activeDot = isLoop ? positionToDotIndex(position, count) : 0;

  /**
   * Блокировка на время анимации + страховка. Раньше блокировку снимал ТОЛЬКО transitionend:
   * если анимации не было (клик по точке текущего слайда, быстрые клики, вкладка в фоне),
   * событие не приходило и слайдер замирал навсегда (точки, стрелки и автопрокрутка не работали).
   * Теперь через TRACK_TRANSITION_MS + запас блокировка снимается в любом случае (и клон петли
   * подменяется на настоящий слайд), даже если transitionend потерялся.
   */
  const lockWithFallback = useCallback(() => {
    isLockedRef.current = true;
    clearSnapTimer();
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      snapLoopClone();
    }, TRACK_TRANSITION_MS + 150);
  }, [clearSnapTimer, snapLoopClone]);

  const goToDot = useCallback(
    (dotIndex: number) => {
      if (count === 0 || isLockedRef.current) return;
      const target = isLoop ? dotIndex + 1 : 0;
      // Точка уже активного слайда — анимации не будет, ничего не делаем (и не блокируем).
      if (target === positionRef.current) return;
      lockWithFallback();
      setAnimating(true);
      setPosition(target);
    },
    [count, isLoop, lockWithFallback],
  );

  const goNext = useCallback(() => {
    if (count === 0 || isLockedRef.current) return;
    lockWithFallback();
    setAnimating(true);
    setPosition((prev) => {
      if (!isLoop) return (prev + 1) % count;
      const next = prev + 1;
      return next > count + 1 ? count + 1 : next;
    });
  }, [count, isLoop, lockWithFallback]);

  const goPrev = useCallback(() => {
    if (count === 0 || isLockedRef.current) return;
    lockWithFallback();
    setAnimating(true);
    setPosition((prev) => {
      if (!isLoop) return (prev - 1 + count) % count;
      const next = prev - 1;
      return next < 0 ? 0 : next;
    });
  }, [count, isLoop, lockWithFallback]);

  const onTouchStart = useCallback((event: TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.touches[0]?.clientX ?? 0;
    setPaused(true);
  }, []);

  const onTouchEnd = useCallback(
    (event: TouchEvent<HTMLDivElement>) => {
      const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
      const delta = endX - touchStartX.current;

      if (Math.abs(delta) >= SWIPE_THRESHOLD_PX && !isLockedRef.current) {
        if (delta < 0) goNext();
        else goPrev();
      }

      setPaused(false);
    },
    [goNext, goPrev],
  );

  const onTouchCancel = useCallback(() => {
    setPaused(false);
  }, []);

  const onTrackTransitionEnd = useCallback(
    (event: TransitionEvent<HTMLDivElement>) => {
      if (!isLoop) return;
      if (event.target !== event.currentTarget) return;
      if (event.propertyName !== "transform") return;
      clearSnapTimer();
      snapLoopClone();
    },
    [isLoop, snapLoopClone, clearSnapTimer],
  );

  useEffect(() => {
    if (!isLoop) return;
    if (position !== count + 1 && position !== 0) return;

    clearSnapTimer();
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      snapLoopClone();
    }, TRACK_TRANSITION_MS + 80);

    return clearSnapTimer;
  }, [position, isLoop, count, snapLoopClone, clearSnapTimer]);

  useEffect(() => {
    const onVisibility = () => {
      const hidden = document.visibilityState === "hidden";
      setTabHidden(hidden);
      if (!hidden) {
        snapLoopClone();
        window.requestAnimationFrame(() => setAnimating(true));
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [snapLoopClone]);

  useEffect(() => {
    if (animating) return;
    const frame = window.requestAnimationFrame(() => {
      setAnimating(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [animating]);

  useEffect(() => {
    if (count <= 1 || paused || tabHidden) return;
    const timer = window.setInterval(goNext, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [count, paused, tabHidden, goNext]);

  if (count === 0) return null;

  const trackIndex = isLoop ? position : 0;
  const offset = peek - trackIndex * (slideWidth + slideGap);

  return (
    <section
      className={`hero-slider${isMobile ? " hero-slider--mobile" : ""}`}
      aria-roledescription="carousel"
      aria-label="Акции и новости"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
    >
      <div className="hero-slider__frame">
        <div
          className="hero-slider__viewport"
          ref={viewportRef}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchCancel}
        >
          <div
            className={`hero-slider__track${animating ? " is-animating" : ""}`}
            style={{
              gap: slideGap,
              transform: slideWidth > 0 ? `translate3d(${offset}px, 0, 0)` : undefined,
            }}
            onTransitionEnd={onTrackTransitionEnd}
          >
            {loopSlides.map((slide, slideIndex) => (
              <SlideCard
                key={`${slide.id}-${slideIndex}`}
                slide={slide}
                width={slideWidth}
                onPrev={goPrev}
                onNext={goNext}
                showArrows={slideIndex === trackIndex}
                isPriority={slideIndex === trackIndex}
              />
            ))}
          </div>

          <div className="hero-slider__edge hero-slider__edge--left" aria-hidden="true" />
          <div className="hero-slider__edge hero-slider__edge--right" aria-hidden="true" />
        </div>

        <div className="hero-slider__pagination" role="tablist" aria-label="Слайды">
          {slides.map((slide, dotIndex) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              className={`hero-slider__dot${dotIndex === activeDot ? " is-active" : ""}`}
              aria-label={`Слайд ${dotIndex + 1}`}
              aria-selected={dotIndex === activeDot}
              onClick={() => goToDot(dotIndex)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
