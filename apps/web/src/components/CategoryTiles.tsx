import type { MenuCategory, MenuProduct } from "../types/catalog";
import { CategoryTileBackground } from "./CategoryTileBackground";
import { categoryTileAccent } from "../data/category-tiles";
import { categoryMinPrice } from "../utils/menu-pricing";
type CategoryTilesProps = {
  categories: MenuCategory[];
  productsByCategory: Map<string, MenuProduct[]>;
  onSelect: (targetCategoryId: string) => void;
};

export function CategoryTiles({ categories, productsByCategory, onSelect }: CategoryTilesProps) {
  return (    <nav className="category-tiles" aria-label="Категории меню">
      <div className="category-tiles__scroll">
        <ul
          className="category-tiles__grid"
          style={{ ["--category-nav-count" as string]: categories.length }}
        >
          {categories.map((category) => {
            const products = productsByCategory.get(category.id) ?? [];
            const minPrice = categoryMinPrice(products);
            const accent = categoryTileAccent(category.id);

            return (
              <li key={category.id}>
                <button
                  type="button"
                  className="category-tiles__item"
                  style={{ backgroundColor: accent }}
                  onClick={() => onSelect(category.id)}
                  aria-label={`${category.name}${minPrice != null ? `, от ${minPrice} ₽` : ""}`}
                >
                  <CategoryTileBackground categoryId={category.id} imageUrl={category.imageUrl} />                  <span className="category-tiles__caption">{category.name}</span>
                  <span className="category-tiles__hover">
                    <span className="category-tiles__name">{category.name}</span>
                    {minPrice != null ? (
                      <span className="category-tiles__price">от {minPrice} ₽</span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
