import { useState } from "react";
import { NavLink } from "react-router-dom";
import { useAdminAuth } from "../../context/AdminAuthContext";
import type { AdminPermission } from "../../types/admin-auth";
import { AdminChangePasswordDialog } from "./AdminChangePasswordDialog";

export type AdminNavItem = {
  id: AdminPermission;
  label: string;
  to: string;
  disabled?: boolean;
};

export const ADMIN_NAV: AdminNavItem[] = [
  { id: "slider", label: "Слайдер", to: "/admin/slider" },
  { id: "menu", label: "Меню", to: "/admin/menu" },
  { id: "menu", label: "Справочник iiko", to: "/admin/iiko" },
  { id: "reviews", label: "Отзывы", to: "/admin/reviews" },
  { id: "career", label: "Карьера", to: "/admin/career" },
  { id: "privacy", label: "Политика", to: "/admin/privacy" },
];

export function AdminSidebar() {
  const { user, logout } = useAdminAuth();
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);

  const visibleNav =
    user?.role === "master" ? ADMIN_NAV : ADMIN_NAV.filter((item) => user?.permissions.includes(item.id));

  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar__brand">
        <span className="admin-sidebar__logo">FIRE FOOD</span>
        <span className="admin-sidebar__badge">{user?.role === "master" ? "Master Admin" : "Admin"}</span>
        {user ? <span className="admin-sidebar__user">{user.username}</span> : null}
      </div>
      <nav className="admin-sidebar__nav" aria-label="Разделы админки">
        {visibleNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `admin-sidebar__link${isActive ? " is-active" : ""}`}
            end
          >
            {item.label}
          </NavLink>
        ))}
        {user?.role === "master" ? (
          <NavLink
            to="/admin/users"
            className={({ isActive }) => `admin-sidebar__link${isActive ? " is-active" : ""}`}
            end
          >
            Админы
          </NavLink>
        ) : null}
      </nav>

      <div className="admin-sidebar__footer">
        {user?.role === "master" ? (
          <button type="button" className="admin-sidebar__action" onClick={() => setPasswordDialogOpen(true)}>
            Сменить пароль
          </button>
        ) : null}
        <button type="button" className="admin-sidebar__action" onClick={() => void logout()}>
          Выйти
        </button>
        <NavLink to="/" className="admin-sidebar__back">
          ← На сайт
        </NavLink>
      </div>

      {user?.role === "master" ? (
        <AdminChangePasswordDialog open={passwordDialogOpen} onClose={() => setPasswordDialogOpen(false)} />
      ) : null}
    </aside>
  );
}
