import type { CartLine, MenuProduct, MenuSubcategory } from "../types/catalog";
import { HomeProductCard } from "./HomeProductCard2";

type HomeMenuSectionProps = {
  sectionId: string;
  title: string;
  /** Подкатегории раздела (например, горячие / холодные напитки) */
  subcategories?: MenuSubcategory[];
  products: MenuProduct[];
  onProductSelect: (line: CartLine) => void;
};

type ProductGroup = { id: string; title: string | null; products: MenuProduct[] };

/** Товары по подкатегориям в их порядке; без подкатегории (или с удалённой) — в конце, без подзаголовка. */
function groupBySubcategory(products: MenuProduct[], subcategories?: MenuSubcategory[]): ProductGroup[] {
  if (!subcategories?.length) return [{ id: "all", title: null, products }];
  const groups: ProductGroup[] = subcategories.map((sub) => ({
    id: sub.id,
    title: sub.name,
    products: products.filter((p) => p.subcategoryId === sub.id),
  }));
  const known = new Set(subcategories.map((sub) => sub.id));
  groups.push({ id: "rest", title: null, products: products.filter((p) => !p.subcategoryId || !known.has(p.subcategoryId)) });
  return groups.filter((g) => g.products.length > 0);
}

export function HomeMenuSection({
  sectionId,
  title,
  subcategories,
  products,
  onProductSelect,
}: HomeMenuSectionProps) {
  const groups = groupBySubcategory(products, subcategories);
  return (
    <section
      id={`category-${sectionId}`}
      className="home-menu-section"
      aria-labelledby={`category-title-${sectionId}`}
    >
      <h2 id={`category-title-${sectionId}`} className="home-menu-section__title">
        {title}
      </h2>
      {groups.map((group) => (
        <div key={group.id} className="home-menu-section__group">
          {group.title ? <h3 className="home-menu-section__subtitle">{group.title}</h3> : null}
          <div className="home-menu-section__grid">
            {group.products.map((product) => (
              <HomeProductCard key={product.id} product={product} onSelect={onProductSelect} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
