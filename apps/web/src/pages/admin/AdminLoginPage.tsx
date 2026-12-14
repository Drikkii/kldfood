import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAdminAuth } from "../../context/AdminAuthContext";
// Страница логина рендерится отдельно от AdminLayout (у неё нет общего
// сайдбара) — admin.css раньше подгружался только через AdminLayout,
// который теперь отдельный lazy-чанк. Без прямого импорта здесь при заходе
// сразу на /admin/login (или обновлении страницы на ней) стили вообще не
// загружались — верстка была голой.
import "../../styles/admin.css";

type LoginTab = "admin" | "master";

export function AdminLoginPage() {
  const { user, loading, login } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState<LoginTab>("admin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!loading && user) {
    const from = (location.state as { from?: string } | null)?.from ?? "/admin";
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(username.trim(), password);
      navigate("/admin", { replace: true });
    } catch {
      setError("Неверный логин или пароль");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-login">
      <div className="admin-login__card">
        <div className="admin-login__brand">
          <span className="admin-login__logo">FIRE FOOD</span>
          <span className="admin-login__subtitle">Вход в админку</span>
        </div>

        <div className="admin-login__tabs" role="tablist" aria-label="Тип входа">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "admin"}
            className={`admin-login__tab${tab === "admin" ? " is-active" : ""}`}
            onClick={() => setTab("admin")}
          >
            Admin
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "master"}
            className={`admin-login__tab${tab === "master" ? " is-active" : ""}`}
            onClick={() => setTab("master")}
          >
            Master Admin
          </button>
        </div>

        <form className="admin-login__form" onSubmit={handleSubmit}>
          <label className="admin-field">
            <span className="admin-field__label">Логин</span>
            <input
              className="admin-field__input"
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              required
              autoFocus
            />
          </label>
          <label className="admin-field">
            <span className="admin-field__label">Пароль</span>
            <input
              className="admin-field__input"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          {error ? (
            <p className="admin-login__error" role="alert">
              {error}
            </p>
          ) : null}

          <button type="submit" className="admin-page__primary admin-login__submit" disabled={busy}>
            {busy ? "Входим…" : "Войти"}
          </button>
        </form>
      </div>
    </div>
  );
}
