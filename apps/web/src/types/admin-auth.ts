export type AdminPermission = "slider" | "menu" | "reviews" | "career" | "privacy";

export type AdminRole = "master" | "admin";

export type AdminUser = {
  id: string;
  username: string;
  role: AdminRole;
  permissions: AdminPermission[];
  createdAt?: string;
};
