import { useEffect, useState, type FormEvent } from "react";
import { adminSetUserPassword } from "../../api/admin-client";
import { lockPageScroll } from "../../utils/lock-page-scroll";

type AdminSetUserPasswordDialogProps = {
  userId: string | null;
  username: string;
  onClose: () => void;
};

export function AdminSetUserPasswordDialog({ userId, username, onClose }: AdminSetUserPasswordDialogProps) {
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const open = userId != null;

  useEffect(() => {
    if (!open) return;
    setNewPassword("");
    setError(null);
    setDone(false);
    const unlock = lockPageScroll();
    return unlock;
  }, [open]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;
    setError(null);
    setBusy(true);
    try {
      await adminSetUserPassword(userId, newPassword);
      setDone(true);
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(code === "weak_password" ? "Пароль должен быть не короче 8 символов" : "Не удалось сменить пароль");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-confirm" role="dialog" aria-modal="true" aria-labelledby="admin-set-password-title">
      <button type="button" className="admin-confirm__backdrop" aria-label="Закрыть" onClick={onClose} />
      <div className="admin-confirm__panel">
        <h2 id="admin-set-password-title" className="admin-confirm__title">
          Новый пароль для «{username}»
        </h2>

        {done ? (
          <>
            <p className="admin-confirm__message">
              Пароль обновлён. Сообщите его админу — здесь он больше не отображается.
            </p>
            <div className="admin-confirm__actions">
              <button type="button" className="admin-confirm__confirm" onClick={onClose}>
                Готово
              </button>
            </div>
          </>
        ) : (
          <form className="admin-login__form" onSubmit={handleSubmit}>
            <label className="admin-field">
              <span className="admin-field__label">Новый пароль</span>
              <input
                className="admin-field__input"
                type="text"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                minLength={8}
                required
                autoFocus
              />
              <span className="admin-field__hint">Минимум 8 символов. Прежний пароль знать не нужно.</span>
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
