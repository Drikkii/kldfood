import { useCallback, useEffect, useMemo, useState } from "react";
import { CategoryTiles } from "../components/CategoryTiles";
import { HomeMenuSection } from "../components/HomeMenuSection";
import { MenuDisclaimer } from "../components/MenuDisclaimer";
import { ReviewsSection } from "../components/ReviewsSection";
import { MobileCart } from "../components/MobileCart";
import { StickyCart } from "../components/StickyCart";
import { useSession } from "../context/SessionContext";
import { FALLBACK_CATEGORIES, FALLBACK_PRODUCTS } from "../data/fallback-menu";
import { REVIEWS } from "../data/reviews";
import type { CartLine, MenuCategory, MenuProduct } from "../types/catalog";
import type { Review } from "../types/review";
import { loadMenu } from "../utils/load-menu";
import { loadReviews } from "../utils/load-reviews";
import { sortMenuProducts } from "../utils/menu-sort";
import { ensureMenuProductSizes } from "../utils/product-size";

function scrollToCategory(categoryId: string) {
  const el = document.getElementById(`category-${categoryId}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function HomePage() {
  const { location, tryAddToCart } = useSession();
  // Стартуем не с пустого массива, а сразу с fallback-данными (тот же
  // menu-seed.json, что отдаёт API, зашит в сборку) — товары видны на
  // первом рендере, без пустого экрана до ответа сервера. Реальные данные
  // подменяют их бесшовно, когда приходит ответ API.
  const [categories, setCategories] = useState<MenuCategory[]>(FALLBACK_CATEGORIES);
  const [products, setProducts] = useState<MenuProduct[]>(() =>
    ensureMenuProductSizes(FALLBACK_PRODUCTS),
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
    // Периодический опрос — см. HomePage2.tsx: без этого пользователь,
    // который не переключает вкладку, мог сколько угодно долго видеть
    // устаревшие цены/состав после правок в админке.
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

  return (
    <>
      <div className="home-catalog">
        <aside className="home-catalog__categories home-catalog__rail">
          <CategoryTiles
            categories={categories}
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
