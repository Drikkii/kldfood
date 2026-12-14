import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent,
  type TransitionEvent,
} from "react";
import { REVIEWS } from "../data/reviews";
import type { Review } from "../types/review";
import { ReviewFormModal } from "./ReviewFormModal2";

const SLIDE_GAP_PX = 14;
const TRACK_TRANSITION_MS = 400;
const SWIPE_THRESHOLD_PX = 40;
const LOOP_COPIES = 3;

function ReviewCard({
  review,
  hidden,
  width,
}: {
  review: Review;
  hidden?: boolean;
  width?: number;
}) {
  return (
    <article
      className="home-reviews-card"
      aria-hidden={hidden}
      style={width ? { width, flexBasis: width } : undefined}
    >
      <header className="home-reviews-card__head">
        <h3 className="home-reviews-card__author">{review.author}</h3>
      </header>
      <p className="home-reviews-card__text">{review.text}</p>
    </article>
  );
}

type ReviewsSectionProps = {
  reviews?: Review[];
};

export function ReviewsSection({ reviews = REVIEWS }: ReviewsSectionProps) {
  const count = reviews.length;
  const isLoop = count > 1;
  const [formOpen, setFormOpen] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef(0);
  const isLockedRef = useRef(false);
  const snapTimerRef = useRef<number | null>(null);
  const startPosition = isLoop ? count : 0;
  const positionRef = useRef(startPosition);

  const [position, setPosition] = useState(startPosition);
  const [animating, setAnimating] = useState(false);
  const [slideWidth, setSlideWidth] = useState(0);
  const [ready, setReady] = useState(false);

  positionRef.current = position;

  const loopReviews = useMemo(() => {
    if (!isLoop) return reviews;
    return Array.from({ length: LOOP_COPIES }, () => reviews).flat();
  }, [isLoop, reviews]);

  const measureSlideWidth = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return 0;

    const probe = el.querySelector<HTMLElement>(".home-reviews-card");
    return probe?.offsetWidth ?? 0;
  }, []);

  /*
   * useEffect, а не useLayoutEffect: карточки уже получают корректную
   * ширину из CSS (flex: 0 0 min(...)) — offsetWidth здесь нужен только
   * для точного пиксельного расчёта transform-сдвига трека, не для
   * видимого размера карточек. useLayoutEffect читал бы offsetWidth
   * синхронно ДО отрисовки (принудительная синхронная компоновка,
   * блокирующая paint) — useEffect делает то же самое уже после отрисовки,
   * без визуальной разницы (позиционирование трека скрыто до готовности).
   */
  useEffect(() => {
    const width = measureSlideWidth();
    if (width > 0) {
      setSlideWidth(width);
      setReady(true);
    }
  }, [measureSlideWidth, loopReviews.length]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const observer = new ResizeObserver(() => {
      const width = measureSlideWidth();
      if (width > 0) setSlideWidth(width);
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [measureSlideWidth]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setAnimating(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const clearSnapTimer = useCallback(() => {
    if (snapTimerRef.current != null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
  }, []);

  const unlock = useCallback(() => {
    isLockedRef.current = false;
  }, []);

  const snapLoopWindow = useCallback(() => {
    if (!isLoop) {
      unlock();
      return;
    }

    const pos = positionRef.current;

    if (pos >= count * 2) {
      setAnimating(false);
      setPosition(pos - count);
      window.requestAnimationFrame(unlock);
      return;
    }

    if (pos < count) {
      setAnimating(false);
      setPosition(pos + count);
      window.requestAnimationFrame(unlock);
      return;
    }

    unlock();
  }, [count, isLoop, unlock]);

  const goNext = useCallback(() => {
    if (count === 0 || isLockedRef.current) return;
    isLockedRef.current = true;
    clearSnapTimer();
    setAnimating(true);
    setPosition((prev) => prev + 1);
  }, [count, clearSnapTimer]);

  const goPrev = useCallback(() => {
    if (count === 0 || isLockedRef.current) return;
    isLockedRef.current = true;
    clearSnapTimer();
    setAnimating(true);
    setPosition((prev) => prev - 1);
  }, [count, clearSnapTimer]);

  const onTrackTransitionEnd = useCallback(
    (event: TransitionEvent<HTMLDivElement>) => {
      if (!isLoop) return;
      if (event.target !== event.currentTarget) return;
      if (event.propertyName !== "transform") return;
      clearSnapTimer();
      snapLoopWindow();
    },
    [isLoop, snapLoopWindow, clearSnapTimer],
  );

  useEffect(() => {
    if (!isLoop) return;
    if (position >= count && position < count * 2) return;

    clearSnapTimer();
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      snapLoopWindow();
    }, TRACK_TRANSITION_MS + 80);

    return clearSnapTimer;
  }, [position, isLoop, count, snapLoopWindow, clearSnapTimer]);

  useEffect(() => {
    if (animating) return;
    const frame = window.requestAnimationFrame(() => setAnimating(true));
    return () => window.cancelAnimationFrame(frame);
  }, [animating]);

  const onTouchStart = useCallback((event: TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.touches[0]?.clientX ?? 0;
  }, []);

  const onTouchEnd = useCallback(
    (event: TouchEvent<HTMLDivElement>) => {
      const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
      const delta = endX - touchStartX.current;

      if (Math.abs(delta) >= SWIPE_THRESHOLD_PX && !isLockedRef.current) {
        if (delta < 0) goNext();
        else goPrev();
      }
    },
    [goNext, goPrev],
  );

  const step = slideWidth + SLIDE_GAP_PX;
  const offset = position * step;

  return (
    <section className="home-reviews" id="reviews" aria-labelledby="home-reviews-title">
      <div className="home-reviews__head">
        <h2 id="home-reviews-title" className="home-reviews__title">
          Отзывы
        </h2>
        <button type="button" className="home-reviews__add" onClick={() => setFormOpen(true)}>
          Добавить отзыв
        </button>
      </div>

      <div
        className={`home-reviews__viewport${ready ? " is-ready" : ""}`}
        ref={viewportRef}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <div
          className={`home-reviews__track${animating ? " is-animating" : ""}`}
          style={{
            gap: SLIDE_GAP_PX,
            transform: step > 0 ? `translate3d(-${offset}px, 0, 0)` : undefined,
          }}
          onTransitionEnd={onTrackTransitionEnd}
          aria-live="polite"
        >
          {loopReviews.map((review, slideIndex) => (
            <ReviewCard
              key={`${review.id}-${slideIndex}`}
              review={review}
              width={slideWidth > 0 ? slideWidth : undefined}
              hidden={slideIndex !== position}
            />
          ))}
        </div>
      </div>

      {count > 1 ? (
        <div className="home-reviews__controls">
          <button
            type="button"
            className="home-reviews__arrow home-reviews__arrow--prev"
            aria-label="Предыдущий отзыв"
            onClick={goPrev}
          >
            <span aria-hidden="true" />
          </button>
          <button
            type="button"
            className="home-reviews__arrow home-reviews__arrow--next"
            aria-label="Следующий отзыв"
            onClick={goNext}
          >
            <span aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <ReviewFormModal open={formOpen} onClose={() => setFormOpen(false)} />
    </section>
  );
}
