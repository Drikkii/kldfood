import type { ProductQuantityUnit } from "../../utils/product-quantity";
import { PRODUCT_QUANTITY_UNITS } from "../../utils/product-quantity";

type AdminProductQuantityFieldProps = {
  value: string;
  unit: ProductQuantityUnit;
  onValueChange: (value: string) => void;
  onUnitChange: (unit: ProductQuantityUnit) => void;
  /** Вызывается при потере фокуса полем значения — для сохранения по blur, как остальные поля. */
  onValueBlur?: () => void;
  label?: string;
  hint?: string;
};

export function AdminProductQuantityField({
  value,
  unit,
  onValueChange,
  onUnitChange,
  onValueBlur,
  label = "Минимальная грамовка",
  hint = "Базовое значение для мини-размера. На карточке цифра меняется при выборе размера.",
}: AdminProductQuantityFieldProps) {
  return (
    <label className="admin-field">
      <span className="admin-field__label">{label}</span>
      <div className="admin-quantity-field">
        <input
          className="admin-field__input admin-quantity-field__input"
          type="text"
          placeholder="370"
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          onBlur={onValueBlur}
        />
        <select
          className="admin-field__input admin-quantity-field__unit"
          value={unit}
          aria-label="Единица измерения"
          onChange={(event) => onUnitChange(event.target.value as ProductQuantityUnit)}
        >
          {PRODUCT_QUANTITY_UNITS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      {hint ? <span className="admin-field__hint">{hint}</span> : null}
    </label>
  );
}
