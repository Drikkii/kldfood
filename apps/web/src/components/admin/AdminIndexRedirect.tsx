import { Navigate } from "react-router-dom";
import { useAdminAuth } from "../../context/AdminAuthContext";
import { ADMIN_NAV } from "./AdminSidebar";

export function AdminIndexRedirect() {
  const { user } = useAdminAuth();

  const firstAllowed =
    user?.role === "master" ? ADMIN_NAV[0] : ADMIN_NAV.find((item) => user?.permissions.includes(item.id));

  if (firstAllowed) return <Navigate to={firstAllowed.to} replace />;

  return (
    <div className="admin-page">
      <div className="admin-page__empty">
        <p>Пока нет доступа ни к одному разделу. Обратитесь к Master Admin.</p>
      </div>
    </div>
  );
}
