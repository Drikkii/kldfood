import type { MenuProduct, VariantGroup, VariantOption } from "../types/catalog";
import { isDonerProduct, isLavashDogProduct, sizeOptionIconKey } from "../utils/product-size";
import { DonerSizeIcon } from "./DonerSizeIcon2";
import { LavashSizeIcon } from "./LavashSizeIcon2";
import { ShawarmaSizeIcon } from "./ShawarmaSizeIcon2";
import type { SizeIconKey } from "../types/catalog";

/** Наггетсы и крылья (по названию — сработает и для новых позиций из админки). */
function isSnackProduct(product: MenuProduct): boolean {
  const name = product.name.toLowerCase();
  return name.includes("наггетс") || name.includes("крыл");
}

/** Для закусок размер иконки шаурмы — как у картофеля фри: первый вариант standard, последний mega. */
function snackSizeKey(index: number, count: number): SizeIconKey {
  return count > 1 && index === count - 1 ? "mega" : "standard";
}

type ProductSizePickerProps = {
  group: VariantGroup;
  product: MenuProduct;
  selectedOptionId: string;
  onSelect: (optionId: string) => void;
  disabled?: boolean;
};

export function ProductSizePicker({
  group,
  product,
  selectedOptionId,
  onSelect,
  disabled = false,
}: ProductSizePickerProps) {
  return (
    <div className="product-size-picker" role="group" aria-label={group.name}>
      {group.options.map((option, index) => (
        <SizeOptionButton
          key={option.id}
          product={product}
          option={option}
          snackSize={snackSizeKey(index, group.options.length)}
          selected={option.id === selectedOptionId}
          disabled={disabled || option.stopped}
          onSelect={() => onSelect(option.id)}
        />
      ))}
    </div>
  );
}

type SizeOptionButtonProps = {
  product: MenuProduct;
  option: VariantOption;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  snackSize: SizeIconKey;
};

function SizeOptionButton({ product, option, selected, disabled, onSelect, snackSize }: SizeOptionButtonProps) {
  const iconKey = isSnackProduct(product) ? snackSize : sizeOptionIconKey(option);
  const SizeIcon = isLavashDogProduct(product)
    ? LavashSizeIcon
    : isDonerProduct(product)
      ? DonerSizeIcon
      : ShawarmaSizeIcon;

  return (
    <button
      type="button"
      className={`product-size-picker__btn${selected ? " is-selected" : ""}`}
      aria-label={option.name}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
    >
      <SizeIcon size={iconKey} selected={selected} />
    </button>
  );
}
