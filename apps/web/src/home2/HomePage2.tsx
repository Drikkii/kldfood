import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CategoryTiles } from "./CategoryTiles2";
import { HomeMenuSection } from "./HomeMenuSection2";
import { MenuDisclaimer } from "./MenuDisclaimer2";
import { ReviewsSection } from "./ReviewsSection2";
import { MobileCart } from "./MobileCart2";
import { StickyCart } from "./StickyCart2";
import { useSession } from "../context/SessionContext";
import { FALLBACK_CATEGORIES, FALLBACK_PRODUCTS } from "../data/fallback-menu";
import { REVIEWS } from "../data/reviews";
import type { CartLine, MenuCategory, MenuProduct } from "../types/catalog";
import type { Review } from "../types/review";
import { loadMenu } from "../utils/load-menu";
import { ensureMenuProductSizes } from "../utils/product-size";
import { loadReviews } from "../utils/load-reviews";
import { sortMenuProducts } from "../utils/menu-sort";

/** Меню, вшитое сервером в HTML (seo.php) — только если в нём есть товары. */
function inlineMenu(): { categories: MenuCategory[]; products: MenuProduct[] } | null {
  const m = (window as unknown as { __FF_MENU__?: { categories?: unknown; products?: unknown } }).__FF_MENU__;
  if (!m || !Array.isArray(m.categories) || !Array.isArray(m.products) || m.products.length === 0) return null;
  return { categories: m.categories as MenuCategory[], products: m.products as MenuProduct[] };
}

function scrollToCategory(categoryId: string) {
  const el = document.getElementById(`category-${categoryId}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
}

/**
 * focusCategoryId — для страниц под поисковые запросы (/shaurma, /doner…): та же главная,
 * но сразу промотанная к нужной категории. Адрес не меняется, редиректа нет — человек
 * видит то же меню, что поисковик в HTML этой страницы (apps/api-php/seo.php).
 */
export function HomePage2({ focusCategoryId }: { focusCategoryId?: string } = {}) {
  const { location, tryAddToCart } = useSession();

  useEffect(() => {
    if (!focusCategoryId) return;
    // Ждём, пока отрисуются секции меню и картинки над ними займут место.
    const t1 = window.setTimeout(() => scrollToCategory(focusCategoryId), 60);
    const t2 = window.setTimeout(() => scrollToCategory(focusCategoryId), 600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusCategoryId]);
  // Стартуем не с пустого массива, а сразу с fallback-данными (тот же
  // menu-seed.json, что отдаёт API, зашит в сборку) — товары видны на
  // первом рендере, без пустого экрана до ответа сервера. Реальные данные
  // подменяют их бесшовно, когда приходит ответ API.
  // Обновлено 2026-11-27: если сервер вшил меню в HTML (seo.php → window.__FF_MENU__),
  // стартуем с него — это актуальные данные админки, и картинки совпадают с preload.
  const [categories, setCategories] = useState<MenuCategory[]>(
    () => inlineMenu()?.categories ?? FALLBACK_CATEGORIES,
  );
  const [products, setProducts] = useState<MenuProduct[]>(() =>
    ensureMenuProductSizes(inlineMenu()?.products ?? FALLBACK_PRODUCTS),
  );
  const [error, setError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Review[]>(REVIEWS);

  useEffect(() => {
    loadReviews().then(setReviews);
  }, []);

  useEffect(() => {
    loadMenu(location?.id ?? null)
      .then((data) => {
        setCategories(data.categories);
        setProducts(data.products);
        setError(null);
      })
      .catch((e) => setError(String(e.message)));
  }, [location?.id]);

  /*
   * Раньше меню обновлялось только когда пользователь возвращался на
   * вкладку (focus/visibilitychange) — если он просто сидит на странице
   * и никуда не переключается, а админ в это время меняет цену, состав
   * добавок или скрывает товар, покупатель видит устаревшие данные
   * сколько угодно долго. Добавлен периодический опрос (раз в 45 сек,
   * только пока вкладка видима) — тот же путь, что и focus-обновление,
   * просто ещё один триггер. Сама оплата всё равно всегда пересчитывается
   * и проверяется на бэкенде (cart-validation.js) независимо от того, что
   * показано в интерфейсе — это подстраховка для UX, а не единственная
   * защита от рассинхрона.
   */
  useEffect(() => {
    function reloadMenu() {
      if (document.visibilityState !== "visible") return;
      loadMenu(location?.id ?? null)
        .then((data) => {
          setCategories(data.categories);
          setProducts(data.products);
        })
        .catch(() => undefined);
    }

    window.addEventListener("focus", reloadMenu);
    document.addEventListener("visibilitychange", reloadMenu);
    const intervalId = window.setInterval(reloadMenu, 45_000);
    return () => {
      window.removeEventListener("focus", reloadMenu);
      document.removeEventListener("visibilitychange", reloadMenu);
      window.clearInterval(intervalId);
    };
  }, [location?.id]);

  const productsByCategory = useMemo(() => {
    const map = new Map<string, MenuProduct[]>();
    for (const product of products) {
      const list = map.get(product.categoryId) ?? [];
      list.push(product);
      map.set(product.categoryId, list);
    }
    for (const [categoryId, list] of map) {
      map.set(categoryId, sortMenuProducts(list));
    }
    return map;
  }, [products]);

  const homeSections = useMemo(
    () =>
      categories
        .map((category) => ({
          id: category.id,
          title: category.name,
          subcategories: category.subcategories,
          products: productsByCategory.get(category.id) ?? [],
        }))
        .filter((section) => section.products.length > 0),
    [categories, productsByCategory],
  );

  const onCategorySelect = useCallback((categoryId: string) => {
    scrollToCategory(categoryId);
  }, []);

  const onProductSelect = useCallback(
    (line: CartLine) => {
      tryAddToCart(line);
    },
    [tryAddToCart],
  );

  const categoriesRailRef = useRef<HTMLElement>(null);

  /*
   * Скролл у левой колонки категорий должен появляться, только когда она
   * реально не помещается — а не по прикидочному calc() в CSS. Точно
   * посчитать доступную высоту через calc(100vh - ...) на практике не
   * получилось надёжно: в неё легко закрадываются лишние пиксели от
   * паддингов/бордеров/отрицательных margin (например, padding под свечение
   * плиток при наведении), из-за которых браузер решает, что контент чуть
   * не помещается, и рисует скролл, даже когда визуально всё видно целиком.
   * Меряем реальную доступную высоту в рантайме (от текущего top элемента,
   * который корректно отражает и обычное положение, и "прилипшее" — sticky
   * top тоже возвращается через getBoundingClientRect) и подгоняем
   * max-height под неё — так число всегда точное, а не подобранное на глаз.
   */
  useEffect(() => {
    const el = categoriesRailRef.current;
    if (!el) return;

    const desktopQuery = window.matchMedia("(min-width: 1024px)");

    function updateMaxHeight() {
      if (!el) return;
      if (!desktopQuery.matches) {
        el.style.maxHeight = "";
        return;
      }
      const rect = el.getBoundingClientRect();
      const available = window.innerHeight - rect.top - 12;
      el.style.maxHeight = `${Math.max(available, 0)}px`;
    }

    updateMaxHeight();
    window.addEventListener("resize", updateMaxHeight);
    window.addEventListener("scroll", updateMaxHeight, { passive: true });
    desktopQuery.addEventListener("change", updateMaxHeight);
    return () => {
      window.removeEventListener("resize", updateMaxHeight);
      window.removeEventListener("scroll", updateMaxHeight);
      desktopQuery.removeEventListener("change", updateMaxHeight);
    };
  }, [categories]);

  return (
    <>
      <div className="home-catalog">
        <aside className="home-catalog__categories home-catalog__rail" ref={categoriesRailRef}>
          <CategoryTiles
            categories={categories.filter((c) => (productsByCategory.get(c.id)?.length ?? 0) > 0)}
            productsByCategory={productsByCategory}
            onSelect={onCategorySelect}
          />
        </aside>

        <div className="home-catalog__menu">
          {error ? <p role="alert">{error}</p> : null}

          {homeSections.map((section) => (
            <HomeMenuSection
              key={section.id}
              sectionId={section.id}
              title={section.title}
              subcategories={section.subcategories}
              products={section.products}
              onProductSelect={onProductSelect}
            />
          ))}

          {homeSections.length > 0 ? <MenuDisclaimer /> : null}
        </div>

        <aside className="home-catalog__cart home-catalog__rail">
          <StickyCart products={products} />
        </aside>
      </div>

      <ReviewsSection reviews={reviews} />

      <MobileCart />
    </>
  );
}
