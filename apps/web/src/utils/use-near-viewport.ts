import { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * true, когда элемент подъехал к экрану (с запасом margin) — один раз и навсегда.
 * Для «ленивых» CSS-фонов: у background-image нет loading="lazy", поэтому без этого
 * браузер качает фото всех товаров сразу (~600 КБ на мобилке).
 *
 * Обновлено 2026-11-27: элементы, которые уже на первом экране, получают true ДО первой
 * отрисовки (useLayoutEffect) — иначе фото первой карточки (LCP на мобилке) ждало
 * IntersectionObserver и грузилось на ~2,7 с позже.
 */
export function useNearViewport<T extends Element>(margin = "300px") {
  const ref = useRef<T | null>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");

  useLayoutEffect(() => {
    if (near) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight + 300 && rect.bottom > -300) setNear(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (near) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: margin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near, margin]);

  return [ref, near] as const;
}
