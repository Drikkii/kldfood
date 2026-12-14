import { useEffect, useState, type FormEvent } from "react";
import { adminChangePassword } from "../../api/admin-client";
import { lockPageScroll } from "../../utils/lock-page-scroll";

type AdminChangePasswordDialogProps = {
  open: boolean;
  onClose: () => void;
};

export function AdminChangePasswordDialog({ open, onClose }: AdminChangePasswordDialogProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCurrentPassword("");
    setNewPassword("");
    setError(null);
    setDone(false);
    const unlock = lockPageScroll();
    return unlock;
  }, [open]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await adminChangePassword(currentPassword, newPassword);
      setDone(true);
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code === "wrong_current_password") setError("Текущий пароль неверный");
      else if (code === "weak_password") setError("Новый пароль должен быть не короче 8 символов");
      else setError("Не удалось сменить пароль");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-confirm" role="dialog" aria-modal="true" aria-labelledby="admin-change-password-title">
      <button type="button" className="admin-confirm__backdrop" aria-label="Закрыть" onClick={onClose} />
      <div className="admin-confirm__panel">
        <h2 id="admin-change-password-title" className="admin-confirm__title">
          Сменить пароль
        </h2>

        {done ? (
          <>
            <p className="admin-confirm__message">Пароль обновлён. Он нигде не сохраняется в открытом виде.</p>
            <div className="admin-confirm__actions">
              <button type="button" className="admin-confirm__confirm" onClick={onClose}>
                Готово
              </button>
            </div>
          </>
        ) : (
          <form className="admin-login__form" onSubmit={handleSubmit}>
            <label className="admin-field">
              <span className="admin-field__label">Текущий пароль</span>
              <input
                className="admin-field__input"
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                required
                autoFocus
              />
            </label>
            <label className="admin-field">
              <span className="admin-field__label">Новый пароль</span>
              <input
                className="admin-field__input"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>

            {error ? (
              <p className="admin-login__error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="admin-confirm__actions">
              <button type="button" className="admin-confirm__cancel" disabled={busy} onClick={onClose}>
                Отмена
              </button>
              <button type="submit" className="admin-confirm__confirm" disabled={busy}>
                {busy ? "Сохраняем…" : "Сохранить"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
