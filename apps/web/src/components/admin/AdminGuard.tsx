import type { ReactNode } from "react";
import { useAdminAuth } from "../../context/AdminAuthContext";
import type { AdminPermission } from "../../types/admin-auth";

function Forbidden() {
  return (
    <div className="admin-page">
      <div className="admin-page__empty">
        <p>Нет доступа к этому разделу. Обратитесь к Master Admin.</p>
      </div>
    </div>
  );
}

export function RequirePermission({ scope, children }: { scope: AdminPermission; children: ReactNode }) {
  const { user } = useAdminAuth();
  if (user?.role === "master" || user?.permissions.includes(scope)) return <>{children}</>;
  return <Forbidden />;
}

export function RequireMaster({ children }: { children: ReactNode }) {
  const { user } = useAdminAuth();
  if (user?.role === "master") return <>{children}</>;
  return <Forbidden />;
}
