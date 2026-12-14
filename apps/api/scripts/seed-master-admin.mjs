import bcrypt from "bcryptjs";
import { upsertMasterAdmin } from "../src/services/admin-users-store.js";

const username = process.env.MASTER_ADMIN_USERNAME?.trim();
const password = process.env.MASTER_ADMIN_PASSWORD;

if (!username || !password) {
  console.error("Задай MASTER_ADMIN_USERNAME и MASTER_ADMIN_PASSWORD в окружении перед запуском.");
  process.exit(1);
}
if (password.length < 8) {
  console.error("Пароль слишком короткий (минимум 8 символов).");
  process.exit(1);
}

const passwordHash = bcrypt.hashSync(password, 10);
const user = upsertMasterAdmin({ username, passwordHash });

console.log(`Master Admin «${user.username}» сохранён (id: ${user.id}). Пароль записан только как хэш.`);
