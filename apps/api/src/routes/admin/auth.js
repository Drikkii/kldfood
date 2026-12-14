import { Router } from "express";
import { changeAdminPassword, verifyAdminPassword } from "../../services/admin-users-store.js";
import { clearSessionCookie, issueSessionCookie, requireAuth, requireMaster } from "../../middleware/admin-auth.js";
import { loginRateLimit } from "../../middleware/rate-limit.js";

export const adminAuthRouter = Router();

// Подбор пароля к одной учётке с разных IP (2026-12-14): 8 неудачных за 15 мин — учётка закрыта
// для входа на 15 мин. Как login_guard_* в PHP (там счётчик в файлах, здесь — в памяти).
const LOGIN_FAIL_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_FAIL_LIMIT = 8;
const loginFails = new Map();
const failKey = (u) => String(u).trim().toLowerCase();
const recentFails = (u) => (loginFails.get(failKey(u)) ?? []).filter((t) => t > Date.now() - LOGIN_FAIL_WINDOW_MS);

adminAuthRouter.post("/login", loginRateLimit, (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password) {
    res.status(400).json({ error: "credentials_required" });
    return;
  }

  if (String(username).length > 64 || String(password).length > 200) {
    res.status(401).json({ error: "invalid_credentials" });
    return;
  }
  if (recentFails(username).length >= LOGIN_FAIL_LIMIT) {
    res.set("Retry-After", String(LOGIN_FAIL_WINDOW_MS / 1000)).status(429).json({ error: "too_many_attempts" });
    return;
  }

  const user = verifyAdminPassword(String(username), String(password));
  if (!user) {
    loginFails.set(failKey(username), [...recentFails(username), Date.now()]);
    setTimeout(() => res.status(401).json({ error: "invalid_credentials" }), 300 + Math.random() * 400);
    return;
  }
  loginFails.delete(failKey(username));

  issueSessionCookie(res, user);
  res.json({ user });
});

adminAuthRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

adminAuthRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.adminUser });
});

adminAuthRouter.patch("/password", requireMaster, (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  try {
    changeAdminPassword(req.adminUser.id, currentPassword, newPassword);
    res.json({ ok: true });
  } catch (err) {
    const known = ["wrong_current_password", "weak_password", "user_not_found"];
    res.status(400).json({ error: known.includes(err.message) ? err.message : "change_failed" });
  }
});
