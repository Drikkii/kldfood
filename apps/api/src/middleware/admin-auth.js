import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { findAdminUserById } from "../services/admin-users-store.js";

const COOKIE_NAME = "admin_session";
const TOKEN_TTL = "12h";

export function issueSessionCookie(res, user) {
  const token = jwt.sign(
    { sub: user.id, pwc: user.passwordChangedAt ?? null },
    config.admin.jwtSecret,
    { expiresIn: TOKEN_TTL },
  );
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.admin.cookieSecure,
    maxAge: 12 * 60 * 60 * 1000,
    path: "/",
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: "/" });
}

/**
 * Сессия хранит только id и отметку времени последней смены пароля.
 * Роль и права всегда читаются из актуальной записи — если пароль сменили
 * (или админа удалили), старый токен перестаёт проходить проверку сразу,
 * без ожидания истечения срока действия.
 */
function readSession(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.admin.jwtSecret);
    const user = findAdminUserById(payload.sub);
    if (!user) return null;
    if ((user.passwordChangedAt ?? null) !== (payload.pwc ?? null)) return null;

    return {
      id: user.id,
      username: user.username,
      role: user.role,
      permissions: user.permissions ?? [],
    };
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const session = readSession(req);
  if (!session) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  req.adminUser = session;
  next();
}

export function requireMaster(req, res, next) {
  requireAuth(req, res, () => {
    if (req.adminUser.role !== "master") {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    next();
  });
}

export function requirePermission(scope) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (req.adminUser.role === "master" || req.adminUser.permissions.includes(scope)) {
        next();
        return;
      }
      res.status(403).json({ error: "forbidden" });
    });
  };
}
