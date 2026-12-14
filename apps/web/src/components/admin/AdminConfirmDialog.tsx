import { useEffect } from "react";
import { lockPageScroll } from "../../utils/lock-page-scroll";

type AdminConfirmDialogProps = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function AdminConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Удалить",
  cancelLabel = "Отмена",
  busy = false,
  onConfirm,
  onCancel,
}: AdminConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    const unlock = lockPageScroll();
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div className="admin-confirm" role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title">
      <button
        type="button"
        className="admin-confirm__backdrop"
        aria-label="Закрыть"
        disabled={busy}
        onClick={onCancel}
      />
      <div className="admin-confirm__panel">
        <h2 id="admin-confirm-title" className="admin-confirm__title">
          {title}
        </h2>
        <p className="admin-confirm__message">{message}</p>
        <div className="admin-confirm__actions">
          <button
            type="button"
            className="admin-confirm__cancel"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="admin-confirm__confirm"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Удаление…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
