import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { adminLogin, adminLogout, adminMe } from "../api/admin-client";
import type { AdminUser } from "../types/admin-auth";

type AdminAuthContextValue = {
  user: AdminUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<AdminUser>;
  logout: () => Promise<void>;
};

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith("/admin");
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(isAdminRoute);

  /*
   * /admin/auth/me раньше запрашивался на КАЖДОЙ странице сайта, включая
   * обычных покупателей, которые никогда не заходят в админку — лишний
   * запрос в критической цепочке при первой загрузке (см. "Дерево
   * зависимостей в сети"). Теперь запрашиваем только на маршрутах /admin,
   * и заново — при каждом входе в раздел /admin (проверка свежести сессии).
   */
  useEffect(() => {
    if (!isAdminRoute) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    adminMe()
      .then(({ user: current }) => {
        if (!cancelled) setUser(current);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdminRoute]);

  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener("admin-session-expired", onExpired);
    return () => window.removeEventListener("admin-session-expired", onExpired);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const { user: logged } = await adminLogin(username, password);
    setUser(logged);
    return logged;
  }, []);

  const logout = useCallback(async () => {
    await adminLogout().catch(() => {});
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used within AdminAuthProvider");
  return ctx;
}
