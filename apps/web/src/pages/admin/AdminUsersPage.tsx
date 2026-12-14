import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  adminCreateUser,
  adminDeleteUser,
  adminListUsers,
  adminSetUserPermissions,
} from "../../api/admin-client";
import { AdminConfirmDialog } from "../../components/admin/AdminConfirmDialog";
import { AdminSetUserPasswordDialog } from "../../components/admin/AdminSetUserPasswordDialog";
import type { AdminPermission, AdminUser } from "../../types/admin-auth";

const PERMISSION_LABELS: Record<AdminPermission, string> = {
  slider: "Слайдер",
  menu: "Меню",
  reviews: "Отзывы",
  career: "Карьера",
  privacy: "Политика",
};

export function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [permissions, setPermissions] = useState<AdminPermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<{ id: string; username: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [selected, setSelected] = useState<Set<AdminPermission>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminListUsers();
      setUsers(data.users);
      setPermissions(data.permissions);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function toggle(scope: AdminPermission) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(scope)) next.delete(scope);
      else next.add(scope);
      return next;
    });
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await adminCreateUser({
        username: username.trim(),
        password,
        permissions: [...selected],
      });
      setUsername("");
      setPassword("");
      setSelected(new Set());
      setMessage("Админ создан");
      await load();
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code === "username_taken") setError("Такой логин уже занят");
      else if (code === "weak_password") setError("Пароль должен быть не короче 8 символов");
      else if (code === "username_required") setError("Укажите логин");
      else setError("Не удалось создать админа");
    } finally {
      setBusy(false);
    }
  }

  /** Галочка в строке админа — права сохраняются сразу, без отдельной кнопки. */
  async function toggleUserPermission(user: AdminUser, scope: AdminPermission) {
    const next = user.permissions.includes(scope)
      ? user.permissions.filter((p) => p !== scope)
      : [...user.permissions, scope];
    setBusyUserId(user.id);
    try {
      const { user: saved } = await adminSetUserPermissions(user.id, next);
      setUsers((prev) => prev.map((u) => (u.id === saved.id ? saved : u)));
      setMessage(`Доступ «${user.username}» обновлён`);
    } catch {
      setMessage("Не удалось изменить доступ");
    } finally {
      setBusyUserId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTargetId) return;
    setBusy(true);
    try {
      await adminDeleteUser(deleteTargetId);
      setDeleteTargetId(null);
      setMessage("Админ удалён");
      await load();
    } catch {
      setMessage("Не удалось удалить");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page__header">
        <div>
          <h1 className="admin-page__title">Админы</h1>
          <p className="admin-page__desc">
            Создавайте админов и выдавайте доступ только к нужным разделам. Каждый видит и
            редактирует только то, что вы отметили.
          </p>
        </div>
      </header>

      {message ? <p className="admin-page__toast">{message}</p> : null}

      <section className="admin-users-create">
        <h2 className="admin-review-group__title">Новый админ</h2>
        <form className="admin-slide-editor__fields" onSubmit={handleCreate}>
          <div className="admin-slide-editor__row">
            <label className="admin-field admin-field--grow">
              <span className="admin-field__label">Логин</span>
              <input
                className="admin-field__input"
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
              />
            </label>
            <label className="admin-field admin-field--grow">
              <span className="admin-field__label">Пароль</span>
              <input
                className="admin-field__input"
                type="text"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                required
              />
              <span className="admin-field__hint">Минимум 8 символов, покажется только сейчас на экране.</span>
            </label>
          </div>

          <div className="admin-users-create__scopes">
            <span className="admin-field__label">Доступ к разделам</span>
            <div className="admin-users-create__checkboxes">
              {permissions.map((scope) => (
                <label key={scope} className="admin-field admin-field--checkbox">
                  <input
                    type="checkbox"
                    checked={selected.has(scope)}
                    onChange={() => toggle(scope)}
                  />
                  <span>{PERMISSION_LABELS[scope]}</span>
                </label>
              ))}
            </div>
          </div>

          {error ? (
            <p className="admin-login__error" role="alert">
              {error}
            </p>
          ) : null}

          <button type="submit" className="admin-page__primary" disabled={busy}>
            {busy ? "Создаём…" : "Создать админа"}
          </button>
        </form>
      </section>

      <section className="admin-review-group">
        <h2 className="admin-review-group__title">Все админы ({users.length})</h2>
        {loading ? <p className="admin-page__loading">Загрузка…</p> : null}
        <div className="admin-users-list">
          {users.map((item) => (
            <article key={item.id} className="admin-users-list__row">
              <div>
                <strong>{item.username}</strong>
                <span className="admin-sidebar__badge admin-users-list__role">
                  {item.role === "master" ? "Master Admin" : "Admin"}
                </span>
              </div>
              {item.role === "master" ? (
                <div className="admin-users-list__scopes">Все разделы</div>
              ) : (
                <div className="admin-users-list__scopes admin-users-create__checkboxes">
                  {permissions.map((scope) => (
                    <label key={scope} className="admin-field admin-field--checkbox">
                      <input
                        type="checkbox"
                        checked={item.permissions.includes(scope)}
                        disabled={busyUserId === item.id}
                        onChange={() => void toggleUserPermission(item, scope)}
                      />
                      <span>{PERMISSION_LABELS[scope]}</span>
                    </label>
                  ))}
                </div>
              )}
              {item.role !== "master" ? (
                <div className="admin-users-list__actions">
                  <button
                    type="button"
                    className="admin-sidebar__action"
                    onClick={() => setPasswordTarget({ id: item.id, username: item.username })}
                  >
                    Сменить пароль
                  </button>
                  <button
                    type="button"
                    className="admin-slide-editor__delete"
                    onClick={() => setDeleteTargetId(item.id)}
                  >
                    Удалить
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <AdminConfirmDialog
        open={deleteTargetId != null}
        title="Удалить админа?"
        message="Этот аккаунт потеряет доступ к админке."
        busy={busy}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={() => void confirmDelete()}
      />

      <AdminSetUserPasswordDialog
        userId={passwordTarget?.id ?? null}
        username={passwordTarget?.username ?? ""}
        onClose={() => setPasswordTarget(null)}
      />
    </div>
  );
}
