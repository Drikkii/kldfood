import { Router } from "express";
import {
  ADMIN_PERMISSIONS,
  createAdminUser,
  deleteAdminUser,
  listAdminUsers,
  setAdminPassword,
  setAdminPermissions,
} from "../../services/admin-users-store.js";
import { requireMaster } from "../../middleware/admin-auth.js";

export const adminUsersRouter = Router();

adminUsersRouter.use(requireMaster);

adminUsersRouter.get("/", (_req, res) => {
  res.json({ users: listAdminUsers(), permissions: ADMIN_PERMISSIONS });
});

adminUsersRouter.post("/", (req, res) => {
  const { username, password, permissions } = req.body ?? {};
  try {
    const user = createAdminUser({ username, password, permissions });
    res.status(201).json({ user });
  } catch (err) {
    const known = ["username_required", "weak_password", "username_taken"];
    const code = known.includes(err.message) ? err.message : "create_failed";
    res.status(400).json({ error: code });
  }
});

adminUsersRouter.patch("/:id/password", (req, res) => {
  const { newPassword } = req.body ?? {};
  try {
    setAdminPassword(req.params.id, newPassword);
    res.json({ ok: true });
  } catch (err) {
    const known = ["user_not_found", "weak_password"];
    const code = known.includes(err.message) ? err.message : "change_failed";
    res.status(code === "user_not_found" ? 404 : 400).json({ error: code });
  }
});

adminUsersRouter.patch("/:id/permissions", (req, res) => {
  try {
    const user = setAdminPermissions(req.params.id, req.body?.permissions);
    res.json({ user });
  } catch (err) {
    const known = ["user_not_found", "cannot_edit_master"];
    const code = known.includes(err.message) ? err.message : "update_failed";
    res.status(code === "user_not_found" ? 404 : 400).json({ error: code });
  }
});

adminUsersRouter.delete("/:id", (req, res) => {
  try {
    const removed = deleteAdminUser(req.params.id);
    if (!removed) {
      res.status(404).json({ error: "user_not_found" });
      return;
    }
    res.json({ ok: true, user: removed });
  } catch (err) {
    res.status(400).json({ error: err.message === "cannot_delete_master" ? err.message : "delete_failed" });
  }
});
