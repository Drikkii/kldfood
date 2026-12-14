import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AdminSidebar } from "../components/admin/AdminSidebar";
import { useAdminAuth } from "../context/AdminAuthContext";
import "../styles/admin.css";

export function AdminLayout() {
  const { user, loading } = useAdminAuth();
  const location = useLocation();

  if (loading) {
    return <div className="admin-shell admin-shell--loading">Загрузка…</div>;
  }

  if (!user) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }

  return (
    <div className="admin-shell">
      <AdminSidebar />
      <div className="admin-main">
        <Outlet />
      </div>
    </div>
  );
}
