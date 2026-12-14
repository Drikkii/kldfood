import type { MenuSubcategory } from "../../types/catalog";

type AdminSubcategoriesEditorProps = {
  subcategories: MenuSubcategory[];
  /** Сколько товаров категории в каждой подкатегории — чтобы видеть, что удаляешь. */
  productCounts: Map<string, number>;
  disabled?: boolean;
  onChange: (next: MenuSubcategory[]) => void;
};

function newSubcategoryId() {
  return `sub-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Подкатегории внутри категории (например, «Горячие напитки» / «Холодные напитки»).
 * На сайте — подзаголовки внутри раздела в этом порядке. Сохраняется общей кнопкой «Сохранить».
 */
export function AdminSubcategoriesEditor({
  subcategories,
  productCounts,
  disabled = false,
  onChange,
}: AdminSubcategoriesEditorProps) {
  function update(index: number, patch: Partial<MenuSubcategory>) {
    onChange(subcategories.map((sub, i) => (i === index ? { ...sub, ...patch } : sub)));
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= subcategories.length) return;
    const next = [...subcategories];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  function remove(index: number) {
    onChange(subcategories.filter((_, i) => i !== index));
  }

  function add() {
    onChange([...subcategories, { id: newSubcategoryId(), name: "Новая подкатегория" }]);
  }

  return (
    <div className="admin-subcategories">
      <div className="admin-subcategories__head">
        <h3 className="admin-subcategories__title">Подкатегории</h3>
        <p className="admin-subcategories__hint">
          Подзаголовки внутри раздела на сайте (например, горячие и холодные напитки). Товар
          привязывается к подкатегории в своей карточке ниже. Товары без подкатегории идут в конце
          раздела.
        </p>
      </div>
      {subcategories.length > 0 ? (
        <ul className="admin-subcategories__list">
          {subcategories.map((sub, index) => (
            <li key={sub.id} className="admin-subcategories__row">
              <input
                className="admin-field__input"
                value={sub.name}
                disabled={disabled}
                aria-label="Название подкатегории"
                onChange={(event) => update(index, { name: event.target.value })}
              />
              <span className="admin-subcategories__count">
                товаров: {productCounts.get(sub.id) ?? 0}
              </span>
              <div className="admin-slide-editor__reorder">
                <button
                  type="button"
                  className="admin-slide-editor__reorder-btn"
                  aria-label="Переместить выше"
                  disabled={disabled || index === 0}
                  onClick={() => move(index, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="admin-slide-editor__reorder-btn"
                  aria-label="Переместить ниже"
                  disabled={disabled || index === subcategories.length - 1}
                  onClick={() => move(index, 1)}
                >
                  ↓
                </button>
              </div>
              <button
                type="button"
                className="admin-slide-editor__delete"
                disabled={disabled}
                title="Товары этой подкатегории не удаляются — они переедут в конец раздела"
                onClick={() => remove(index)}
              >
                Убрать
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        className="admin-page__primary admin-page__primary--small"
        disabled={disabled}
        onClick={add}
      >
        + Подкатегория
      </button>
    </div>
  );
}
