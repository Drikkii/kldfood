// Сценарный тест kldfood API: node api-scenario.mjs <baseUrl> <user> <pass> <imagePath> <out.json>
// Проходит админку и заказ, пишет лог {step,status,body} — для сравнения Node vs PHP.
import { readFileSync, writeFileSync } from "node:fs";

const [base, user, pass, imagePath, outFile] = process.argv.slice(2);
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
let cookie = "";
const log = [];
const ctx = {};

async function call(step, method, path, body, { form } = {}) {
  const headers = { cookie };
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["content-type"] = "application/json"; payload = JSON.stringify(body); }
  const r = await fetch(base + path, { method, headers, body: payload });
  const set = r.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  log.push({ step, status: r.status, body: json });
  return json;
}
const img = () => { const f = new FormData(); f.append("file", new Blob([readFileSync(imagePath)], { type: "image/png" }), "x.png"); return f; };

await call("login-bad", "POST", "/admin/auth/login", { username: user, password: "wrong-pass" });
await call("me-anon", "GET", "/admin/auth/me");
await call("login", "POST", "/admin/auth/login", { username: user, password: pass });
await call("me", "GET", "/admin/auth/me");
await call("menu-admin", "GET", "/admin/menu");
const dir0 = await call("iiko-dir", "GET", "/admin/menu/iiko-directory");

const cat = (await call("cat-create", "POST", "/admin/menu/categories", { name: "  Тест категория " })).category;
await call("cat-update", "PUT", `/admin/menu/categories/${cat.id}`, { name: "Тест 2", sort: "7" });
await call("cat-image", "POST", `/admin/menu/categories/${cat.id}/image`, undefined, { form: img() });
await call("prod-create-badcat", "POST", "/admin/menu/products", { categoryId: "nope", name: "x" });
const p1 = (await call("prod-create", "POST", "/admin/menu/products", { categoryId: cat.id, name: "Тест товар", price: "199", weightGrams: 300 })).product;
const p2 = (await call("prod-create-shawarma", "POST", "/admin/menu/products", { categoryId: "cat-shawarma", name: "Шаурма тест", price: 250, weightGrams: 350 })).product;
await call("prod-update-price", "PUT", `/admin/menu/products/${p2.id}`, { priceFrom: 260, description: " опис ", hidden: false, iikoProductId: " abc " });
await call("prod-update-sizes", "PUT", `/admin/menu/products/${p2.id}`, { sizeVariants: [
  { id: "mini", name: "Мини", price: 260, weightGrams: 300 }, { name: "Средняя", price: "300", pieceCount: 2 }, { id: "big", name: "Большая", price: 350, weightGrams: 500, quantityUnit: "ml", iikoSizeId: "s-1" }] });
await call("prod-update-variant-ids", "PUT", `/admin/menu/products/${p2.id}`, { variantIikoIds: { mini: { iikoSizeId: "s-mini" } } });
await call("prod-update-auto", "PUT", `/admin/menu/products/${p2.id}`, { sizeVariantsAuto: true, pieceCount: 3 });
await call("prod-image", "POST", `/admin/menu/products/${p1.id}/image`, undefined, { form: img() });
const m1 = (await call("mod-create", "POST", `/admin/menu/products/${p2.id}/modifiers`, { name: "Сыр", price: "40", weightGrams: 30 })).modifier;
const m2 = (await call("mod-create2", "POST", `/admin/menu/products/${p2.id}/modifiers`, { name: "Халапеньо", price: 30, pieceCount: 5, iikoProductId: "mod-iiko" })).modifier;
await call("mod-update", "PUT", `/admin/menu/products/${p2.id}/modifiers/${m1.id}`, { price: 45, pieceCount: 2, hidden: true });
await call("mod-reorder", "PUT", `/admin/menu/products/${p2.id}/modifiers/reorder`, { order: [m2.id, m1.id] });
await call("mod-reorder-bad", "PUT", `/admin/menu/products/${p2.id}/modifiers/reorder`, { order: [m2.id] });
await call("mod-image", "POST", `/admin/menu/products/${p2.id}/modifiers/${m2.id}/image`, undefined, { form: img() });
const r1 = (await call("rem-create", "POST", `/admin/menu/products/${p2.id}/removables`, { name: "Лук" })).item;
await call("rem-update", "PUT", `/admin/menu/products/${p2.id}/removables/${r1.id}`, { name: "Лук красный", hidden: false });
// Ключи справочника с 2026-12-13: «категория|позиция|текущий id» — берём из первого ответа.
await call("iiko-dir-update", "PUT", "/admin/menu/iiko-directory", {
  modifiers: dir0?.modifiers?.[0] ? { [dir0.modifiers[0].key]: "11111111-1111-4111-8111-111111111111" } : {},
  modifierGroups: dir0?.modifierGroups?.[0] ? { [dir0.modifierGroups[0].key]: "22222222-2222-4222-8222-222222222222" } : {},
  variants: {},
});
await call("iiko-dir-verify", "GET", "/admin/menu/iiko-directory/verify");
await call("prod-reorder", "PUT", `/admin/menu/categories/${cat.id}/products/reorder`, { order: [p1.id] });
await call("cat-delete-busy", "DELETE", `/admin/menu/categories/${cat.id}`);
await call("public-menu", "GET", "/menu?locationId=kgd-europa");

const order = await call("order-create", "POST", "/orders", { fulfillment: "pickup", locationId: "kgd-europa",
  customer: { name: "Тест", phone: "89001234567" }, comment: "тест",
  items: [{ productId: p2.id, quantity: 2, selections: [{ groupId: "size", optionId: "mega" }], modifiers: [{ modifierId: m2.id, quantity: 2 }], excludedIngredientIds: [r1.id] },
          { productId: p1.id, quantity: "1" }] });
await call("order-bad", "POST", "/orders", { fulfillment: "pickup", locationId: "kgd-europa", items: [{ productId: p2.id, quantity: 0 }, { productId: "nope", quantity: 1 }] });
const oid = order?.order?.id;
await call("order-get", "GET", `/orders/${oid}`);
await call("order-pay", "POST", `/orders/${oid}/dev-confirm-payment`);
await call("order-pay-again", "POST", `/orders/${oid}/dev-confirm-payment`);
await call("webhook-iiko-noauth", "POST", "/webhooks/iiko", [{ eventType: "x" }]);
await call("webhook-yk", "POST", "/webhooks/yookassa", { event: "payment.succeeded", object: { id: "nope", status: "succeeded", metadata: {} } });

await call("rem-delete", "DELETE", `/admin/menu/products/${p2.id}/removables/${r1.id}`);
await call("mod-delete", "DELETE", `/admin/menu/products/${p2.id}/modifiers/${m1.id}`);
await call("mod-delete2", "DELETE", `/admin/menu/products/${p2.id}/modifiers/${m2.id}`);
await call("prod-delete", "DELETE", `/admin/menu/products/${p1.id}`);
await call("prod-delete2", "DELETE", `/admin/menu/products/${p2.id}`);
await call("cat-delete", "DELETE", `/admin/menu/categories/${cat.id}`);

const s = (await call("slide-create", "POST", "/admin/hero-slides", { title: " Слайд ", hasPage: 1 })).slide;
await call("slide-update", "PUT", `/admin/hero-slides/${s.id}`, { accent: "", link: " /x ", pageContent: " текст " });
await call("slide-image", "POST", `/admin/hero-slides/${s.id}/image`, undefined, { form: (() => { const f = img(); f.append("variant", "desktop"); return f; })() });
await call("slide-image-badvariant", "POST", `/admin/hero-slides/${s.id}/image`, undefined, { form: (() => { const f = img(); f.append("variant", "tv"); return f; })() });
const slides = (await call("slides-admin", "GET", "/admin/hero-slides")).slides;
await call("slides-reorder", "PUT", "/admin/hero-slides/reorder", { order: slides.map((x) => x.id).reverse() });
await call("slide-public", "GET", `/hero-slides/${s.id}`);
await call("slide-delete", "DELETE", `/admin/hero-slides/${s.id}`);

await call("review-post", "POST", "/reviews", { author: " Тестер ", text: " Вкусно " });
await call("review-post-bad", "POST", "/reviews", { author: "", text: "x" });
const reviews = (await call("reviews-admin", "GET", "/admin/reviews")).reviews;
const rv = reviews.find((r) => r.status === "pending");
await call("review-publish", "PUT", `/admin/reviews/${rv.id}/publish`);
await call("review-delete", "DELETE", `/admin/reviews/${rv.id}`);

const v = (await call("vac-create", "POST", "/admin/vacancies", { title: "Курьер", salaryFrom: "60000", requirements: [" права ", ""], conditions: ["график"] })).vacancy;
await call("vac-update", "PUT", `/admin/vacancies/${v.id}`, { title: "", salaryFrom: -5, schedule: " 2/2 " });
const vacs = (await call("vac-admin", "GET", "/admin/vacancies")).vacancies;
await call("vac-reorder", "PUT", "/admin/vacancies/reorder", { order: vacs.map((x) => x.id).reverse() });
await call("vac-public", "GET", "/vacancies");
await call("vac-delete", "DELETE", `/admin/vacancies/${v.id}`);

const pol = (await call("privacy-admin", "GET", "/admin/privacy-policy")).policy;
await call("privacy-put-empty", "PUT", "/admin/privacy-policy", { documents: [] });
await call("privacy-put", "PUT", "/admin/privacy-policy", { edition: "  Ред.  2 ", documents: pol.documents });
const pdf = new FormData(); pdf.append("file", new Blob(["%PDF-1.4\n%%EOF\n"], { type: "application/pdf" }), "Политика.pdf");
await call("privacy-pdf", "POST", "/admin/privacy-policy/pdf", undefined, { form: pdf });

const u = (await call("user-create", "POST", "/admin/users", { username: "zz-editor", password: "editor-pass-1", permissions: ["menu", "bogus"] })).user;
await call("user-create-weak", "POST", "/admin/users", { username: "zz2", password: "123" });
await call("user-perms", "PATCH", `/admin/users/${u.id}/permissions`, { permissions: ["reviews", "menu"] });
await call("user-pass", "PATCH", `/admin/users/${u.id}/password`, { newPassword: "editor-pass-2" });
await call("users-list", "GET", "/admin/users");
const masterCookie = cookie;
await call("editor-login", "POST", "/admin/auth/login", { username: "zz-editor", password: "editor-pass-2" });
await call("editor-forbidden", "GET", "/admin/vacancies");
await call("editor-allowed", "GET", "/admin/reviews");
cookie = masterCookie;
await call("user-delete", "DELETE", `/admin/users/${u.id}`);
await call("logout", "POST", "/admin/auth/logout");

writeFileSync(outFile, JSON.stringify(log, null, 1));
console.log(log.map((l) => `${l.status} ${l.step}`).join("\n"));
