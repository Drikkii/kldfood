import { useSession } from "../context/SessionContext";

type CartLineControlsProps = {
  index: number;
  quantity: number;
  compact?: boolean;
  onEdit?: () => void;
};

function IconTrash() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"
      />
    </svg>
  );
}

function IconGear() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="currentColor"
        d="M19.14 12.94c.04-.31.06-.63.06-.94 0-.31-.02-.63-.06-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.52-.4-1.08-.73-1.69-.98l-.37-2.15a.484.484 0 0 0-.48-.42h-3.84c-.24 0-.43.17-.47.42l-.37 2.15c-.62.25-1.17.59-1.69.98l-2.39-.96a.488.488 0 0 0-.59.22L2.74 8.81a.49.49 0 0 0 .12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.52.4 1.08.73 1.69.98l.37 2.15c.04.24.23.42.47.42h3.84c.24 0 .44-.18.47-.42l.37-2.15c.62-.25 1.17-.59 1.69-.98l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.49.49 0 0 0-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 15.6 12 3.6 3.6 0 0 1 12 15.6z"
      />
    </svg>
  );
}

export function CartLineControls({ index, quantity, compact, onEdit }: CartLineControlsProps) {
  const { changeCartLineQuantity, removeCartLine } = useSession();

  return (
    <div className={`cart-line-controls${compact ? " cart-line-controls--compact" : ""}`}>
      <div className="cart-line-controls__qty">
        <button
          type="button"
          className="cart-line-controls__btn cart-line-controls__btn--minus"
          aria-label="Уменьшить количество"
          onClick={() => changeCartLineQuantity(index, -1)}
        >
          <span
            className="cart-line-controls__icon cart-line-controls__icon--minus"
            aria-hidden="true"
          />
        </button>
        <span className="cart-line-controls__count">{quantity}</span>
        <button
          type="button"
          className="cart-line-controls__btn cart-line-controls__btn--plus"
          aria-label="Добавить ещё одну"
          onClick={() => changeCartLineQuantity(index, 1)}
        >
          <span
            className="cart-line-controls__icon cart-line-controls__icon--plus"
            aria-hidden="true"
          />
        </button>
      </div>
      {onEdit ? (
        <button
          type="button"
          className="cart-line-controls__edit"
          aria-label="Редактировать позицию"
          onClick={onEdit}
        >
          <IconGear />
        </button>
      ) : null}
      <button
        type="button"
        className="cart-line-controls__remove"
        aria-label="Удалить из корзины"
        onClick={() => removeCartLine(index)}
      >
        <IconTrash />
      </button>
    </div>
  );
}
