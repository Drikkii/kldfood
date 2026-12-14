import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import { adminUsersDataPath } from "../paths.js";

export const ADMIN_PERMISSIONS = ["slider", "menu", "reviews", "career", "privacy"];

function readStore() {
  if (!existsSync(adminUsersDataPath)) return { users: [] };
  const raw = readFileSync(adminUsersDataPath, "utf8");
  return JSON.parse(raw);
}

function writeStore(data) {
  writeFileSync(adminUsersDataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function sanitize(user) {
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

export function listAdminUsers() {
  return readStore().users.map(sanitize);
}

export function findAdminUserByUsername(username) {
  return readStore().users.find((u) => u.username === username) ?? null;
}

export function findAdminUserById(id) {
  return readStore().users.find((u) => u.id === id) ?? null;
}

const TIMING_HASH = bcrypt.hashSync("timing-equalizer", 10);

export function verifyAdminPassword(username, password) {
  const user = findAdminUserByUsername(username);
  // Нет логина — всё равно bcrypt, чтобы по времени ответа не узнать существующие логины (2026-12-14)
  if (!user) {
    bcrypt.compareSync(String(password), TIMING_HASH);
    return null;
  }
  if (!bcrypt.compareSync(password, user.passwordHash)) return null;
  return sanitize(user);
}

export function createAdminUser({ username, password, permissions }) {
  const store = readStore();
  const cleanUsername = String(username ?? "").trim();
  if (!cleanUsername) throw new Error("username_required");
  if (!password || String(password).length < 8) throw new Error("weak_password");
  if (store.users.some((u) => u.username === cleanUsername)) throw new Error("username_taken");

  const cleanPermissions = Array.isArray(permissions)
    ? permissions.filter((p) => ADMIN_PERMISSIONS.includes(p))
    : [];

  const user = {
    id: `admin-${randomUUID().slice(0, 8)}`,
    username: cleanUsername,
    passwordHash: bcrypt.hashSync(String(password), 10),
    role: "admin",
    permissions: cleanPermissions,
    createdAt: new Date().toISOString(),
    passwordChangedAt: new Date().toISOString(),
  };

  store.users.push(user);
  writeStore(store);
  return sanitize(user);
}

export function changeAdminPassword(id, currentPassword, newPassword) {
  const store = readStore();
  const index = store.users.findIndex((u) => u.id === id);
  if (index < 0) throw new Error("user_not_found");
  if (!bcrypt.compareSync(String(currentPassword ?? ""), store.users[index].passwordHash)) {
    throw new Error("wrong_current_password");
  }
  if (!newPassword || String(newPassword).length < 8) throw new Error("weak_password");

  store.users[index].passwordHash = bcrypt.hashSync(String(newPassword), 10);
  store.users[index].passwordChangedAt = new Date().toISOString();
  writeStore(store);
  return sanitize(store.users[index]);
}

/** Master задаёт новый пароль другому админу — без знания старого. */
export function setAdminPassword(id, newPassword) {
  const store = readStore();
  const index = store.users.findIndex((u) => u.id === id);
  if (index < 0) throw new Error("user_not_found");
  if (!newPassword || String(newPassword).length < 8) throw new Error("weak_password");

  store.users[index].passwordHash = bcrypt.hashSync(String(newPassword), 10);
  store.users[index].passwordChangedAt = new Date().toISOString();
  writeStore(store);
  return sanitize(store.users[index]);
}

/** Master меняет набор разделов, доступных админу. У master доступ ко всему по роли. */
export function setAdminPermissions(id, permissions) {
  const store = readStore();
  const index = store.users.findIndex((u) => u.id === id);
  if (index < 0) throw new Error("user_not_found");
  if (store.users[index].role === "master") throw new Error("cannot_edit_master");

  store.users[index].permissions = Array.isArray(permissions)
    ? ADMIN_PERMISSIONS.filter((p) => permissions.includes(p))
    : [];
  writeStore(store);
  return sanitize(store.users[index]);
}

export function deleteAdminUser(id) {
  const store = readStore();
  const index = store.users.findIndex((u) => u.id === id);
  if (index < 0) return null;
  if (store.users[index].role === "master") throw new Error("cannot_delete_master");
  const [removed] = store.users.splice(index, 1);
  writeStore(store);
  return sanitize(removed);
}

/** Используется только скриптом bootstrap-а — не вызывается из HTTP-роутов. */
export function upsertMasterAdmin({ username, passwordHash }) {
  const store = readStore();
  const index = store.users.findIndex((u) => u.role === "master");
  const master = {
    id: index >= 0 ? store.users[index].id : `admin-${randomUUID().slice(0, 8)}`,
    username,
    passwordHash,
    role: "master",
    permissions: [...ADMIN_PERMISSIONS],
    createdAt: index >= 0 ? store.users[index].createdAt : new Date().toISOString(),
    passwordChangedAt: new Date().toISOString(),
  };
  if (index >= 0) store.users[index] = master;
  else store.users.push(master);
  writeStore(store);
  return sanitize(master);
}
