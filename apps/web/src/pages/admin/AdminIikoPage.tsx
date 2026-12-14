import { useCallback, useEffect, useMemo, useState } from "react";
import {
  adminFetchIikoDirectory,
  adminUpdateIikoDirectory,
  adminVerifyIikoDirectory,
  type IikoDirectory,
  type IikoDirectoryDish,
  type IikoDirectoryEntry,
  type IikoDirectoryPatch,
  type IikoMenuIndex,
} from "../../api/admin-menu-client";
import { AdminSaveBar } from "../../components/admin/AdminSaveBar";
import { AdminIikoPriceSync } from "../../components/admin/AdminIikoPriceSync";

/*
 * Справочник iiko (переделан 2026-12-13).
 * - Строки по категориям: в iiko у шаурмы и денера свои «Курица дополнительно», группы «Добавки»
 *   и размеры, у наггетсов и крыльев свои «5 шт». Сохранение строки меняет только её карточки.
 * - «Сверить с iiko» читает внешнее меню iiko (ничего не меняет) и показывает рядом с id
 *   название и цену из iiko, ошибки привязки и подсказки «подставить».
 */

type Section = keyof IikoDirectoryPatch;
type Menu = Extract<IikoMenuIndex, { ok: true }>;
type Tone = "ok" | "warn" | "error" | "muted";
type Check = { tone: Tone; text: string; suggestion?: { id: string; label: string } };
type Row = { key: string; label: string; meta?: string; hidden: boolean; id: string; categoryName: string };

const SECTIONS: { id: Section; title: string; hint: string }[] = [
  {
    id: "dishes",
    title: "Блюда",
    hint: "id самого блюда (productId) в iiko. То же поле, что в карточке товара → «Касса iiko».",
  },
  {
    id: "variants",
    title: "Размеры и объёмы",
    hint: "id размера (sizeId) у блюда в iiko. Строка — один размер в одной категории.",
  },
  {
    id: "modifiers",
    title: "Добавки",
    hint: "id добавки (модификатора) в iiko. Строка — одна добавка во всех карточках своей категории.",
  },
  {
    id: "modifierGroups",
    title: "Группы добавок",
    hint: "id группы модификаторов в iiko, в которой лежат добавки этой категории.",
  },
];

const ID_FIELD = { modifiers: "iikoProductId", modifierGroups: "iikoGroupId", variants: "iikoSizeId" } as const;

/** id в iiko — UUID вида 550e8400-e29b-41d4-a716-446655440000. */
const IIKO_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VERIFY_ERRORS: Record<string, string> = {
  iiko_not_configured: "На сервере не заданы ключи iiko (.env).",
  no_organization: "У точки не указан id организации iiko.",
  no_external_menu: "К интеграции iiko не привязано внешнее меню.",
  iiko_request_failed: "iiko не ответил.",
};

function norm(text: string) {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/g, " ")
    .trim();
}

/** Все слова названия на сайте (по первым 5 буквам) есть в названии iiko. */
function nameMatches(siteName: string, iikoName: string) {
  const words = norm(siteName).split(" ").filter(Boolean);
  const target = norm(iikoName);
  return words.length > 0 && words.every((w) => target.includes(w.slice(0, 5)));
}

function rub(price: number | null | undefined) {
  return price === null || price === undefined ? "без цены" : `${price} ₽`;
}

function entryId(section: Exclude<Section, "dishes">, entry: IikoDirectoryEntry) {
  return entry[ID_FIELD[section]] ?? "";
}

/** iiko-блюда карточек строки (у которых id блюда есть в меню iiko). */
function itemsOf(menu: Menu, entry: IikoDirectoryEntry) {
  return entry.products
    .filter((p) => !p.hidden || entry.onlyHidden)
    .map((p) => ({ product: p, item: p.iikoProductId ? menu.items[p.iikoProductId] : undefined }));
}

function checkDish(menu: Menu, dish: IikoDirectoryDish, id: string): Check {
  if (!id) {
    const found = Object.entries(menu.items).find(([, it]) => nameMatches(dish.name, it.name));
    return {
      tone: dish.hidden ? "muted" : "warn",
      text: "id не задан — блюдо не уйдёт в iiko",
      ...(found ? { suggestion: { id: found[0], label: found[1].name } } : {}),
    };
  }
  const item = menu.items[id];
  if (!item) return { tone: "error", text: `В меню iiko «${menu.menuName}» нет блюда с таким id` };
  const prices = item.sizes.map((s) => (s.sizeName ? `${s.sizeName} ${rub(s.price)}` : rub(s.price))).join(" / ");
  const text = `iiko: ${item.name} · ${prices}`;
  if (!dish.hasSizes && !dish.priceOnModifier && item.sizes.length === 1 && dish.price !== null) {
    if (item.sizes[0].price !== dish.price) {
      return { tone: "warn", text: `${text} — на сайте ${rub(dish.price)}` };
    }
  }
  if (dish.priceOnModifier) return { tone: "ok", text: `${text} (цена — на вкусе соуса)` };
  return { tone: "ok", text };
}

function checkVariant(menu: Menu, entry: IikoDirectoryEntry, id: string): Check {
  const pairs = itemsOf(menu, entry);
  if (!id) {
    const first = pairs.find((p) => p.item)?.item;
    const size = first?.sizes.find((s) => s.sizeId && norm(s.sizeName) === norm(entry.name));
    return {
      tone: entry.onlyHidden ? "muted" : "warn",
      text: "id не задан",
      ...(size?.sizeId ? { suggestion: { id: size.sizeId, label: `${size.sizeName} (${first?.name})` } } : {}),
    };
  }
  const problems: string[] = [];
  let sample = "";
  for (const { product, item } of pairs) {
    if (!item) continue;
    const size = item.sizes.find((s) => s.sizeId === id);
    if (!size) {
      problems.push(`у «${product.name}» в iiko нет такого размера`);
      continue;
    }
    sample ||= size.sizeName || "размер";
    if (product.price !== undefined && product.price !== null && size.price !== product.price) {
      problems.push(`«${product.name}»: сайт ${rub(product.price)} / iiko ${rub(size.price)}`);
    }
  }
  if (!sample && problems.length === 0) return { tone: "muted", text: "блюда этой строки не привязаны к iiko" };
  if (problems.length) return { tone: sample ? "warn" : "error", text: problems.join("; ") };
  return { tone: "ok", text: `iiko: размер «${sample}», цены совпадают` };
}

function checkModifier(menu: Menu, entry: IikoDirectoryEntry, id: string): Check {
  const pairs = itemsOf(menu, entry).filter((p) => p.item);
  if (!id) {
    for (const { item } of pairs) {
      for (const group of item!.modifierGroups) {
        const modId = group.modifierIds.find((m) => menu.modifiers[m] && nameMatches(entry.name, menu.modifiers[m].name));
        if (modId) {
          return {
            tone: entry.onlyHidden ? "muted" : "warn",
            text: "id не задан",
            suggestion: { id: modId, label: `${menu.modifiers[modId].name} · ${rub(menu.modifiers[modId].price)}` },
          };
        }
      }
    }
    return {
      tone: entry.onlyHidden ? "muted" : "warn",
      text: entry.onlyHidden ? "id не задан (только у скрытых)" : "id не задан, похожей добавки у блюд в iiko нет",
    };
  }
  const mod = menu.modifiers[id];
  if (!mod) return { tone: "error", text: `В меню iiko «${menu.menuName}» нет добавки с таким id` };
  const missing = pairs
    .filter(({ item }) => !item!.modifierGroups.some((g) => g.modifierIds.includes(id)))
    .map(({ product }) => product.name);
  const sitePrice = entry.products.find((p) => !p.hidden)?.price ?? entry.products[0]?.price;
  const text = `iiko: ${mod.name} · ${rub(mod.price)}`;
  if (missing.length) {
    return { tone: "error", text: `${text} — но у ${missing.slice(0, 3).map((n) => `«${n}»`).join(", ")}${missing.length > 3 ? " и др." : ""} в iiko такой добавки нет` };
  }
  if (sitePrice !== undefined && sitePrice !== null && mod.price !== null && mod.price !== sitePrice) {
    return { tone: "warn", text: `${text} — на сайте ${rub(sitePrice)}` };
  }
  return { tone: "ok", text };
}

function checkGroup(menu: Menu, entry: IikoDirectoryEntry, id: string): Check {
  const pairs = itemsOf(menu, entry).filter((p) => p.item);
  if (!id) {
    const group = pairs[0]?.item!.modifierGroups.find((g) => nameMatches(entry.name, g.name));
    return {
      tone: entry.onlyHidden ? "muted" : "warn",
      text: "id не задан",
      ...(group ? { suggestion: { id: group.id, label: group.name } } : {}),
    };
  }
  const group = menu.modifierGroups[id];
  if (!group) return { tone: "error", text: `В меню iiko «${menu.menuName}» нет группы с таким id` };
  const missing = pairs.filter(({ item }) => !item!.modifierGroups.some((g) => g.id === id)).map(({ product }) => product.name);
  if (missing.length) return { tone: "error", text: `iiko: ${group.name} — но у «${missing[0]}» в iiko другой набор групп` };
  return { tone: "ok", text: `iiko: ${group.name}` };
}

export function AdminIikoPage() {
  const [directory, setDirectory] = useState<IikoDirectory | null>(null);
  const [drafts, setDrafts] = useState<IikoDirectoryPatch>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [menu, setMenu] = useState<IikoMenuIndex | null>(null);
  const [verifying, setVerifying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setDirectory(await adminFetchIikoDirectory());
    } finally {
      setLoading(false);
    }
  }, []);

  const verify = useCallback(async () => {
    setVerifying(true);
    try {
      setMenu(await adminVerifyIikoDirectory());
    } catch {
      setMenu({ ok: false, error: "iiko_request_failed" });
    } finally {
      setVerifying(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void verify();
  }, [load, verify]);

  const okMenu = menu && menu.ok ? menu : null;
  const dirty = Object.values(drafts).some((map) => map && Object.keys(map).length > 0);

  function valueOf(section: Section, key: string, saved: string) {
    return drafts[section]?.[key] ?? saved;
  }

  function setValue(section: Section, key: string, value: string) {
    setDrafts((prev) => ({ ...prev, [section]: { ...prev[section], [key]: value } }));
  }

  /** Строки и проверки раздела — с учётом черновика. */
  const sections = useMemo(() => {
    if (!directory) return [];
    return SECTIONS.map((section) => {
      const rows: (Row & { check: Check | null })[] =
        section.id === "dishes"
          ? directory.dishes.map((dish) => {
              const id = valueOf("dishes", dish.key, dish.iikoProductId).trim();
              return {
                key: dish.key,
                label: dish.name,
                hidden: dish.hidden,
                id: dish.iikoProductId,
                categoryName: dish.categoryName,
                check: okMenu ? checkDish(okMenu, dish, id) : null,
              };
            })
          : directory[section.id].map((entry) => {
              const saved = entryId(section.id as Exclude<Section, "dishes">, entry);
              const id = valueOf(section.id, entry.key, saved).trim();
              const meta =
                section.id === "variants" || entry.products.length <= 3
                  ? entry.products.map((p) => p.name).join(", ")
                  : `в ${entry.usedIn} карт.`;
              const check = !okMenu
                ? null
                : section.id === "variants"
                  ? checkVariant(okMenu, entry, id)
                  : section.id === "modifiers"
                    ? checkModifier(okMenu, entry, id)
                    : checkGroup(okMenu, entry, id);
              return {
                key: entry.key,
                label: section.id === "variants" && entry.groupName ? `${entry.groupName}: ${entry.name}` : entry.name,
                meta,
                hidden: entry.onlyHidden,
                id: saved,
                categoryName: entry.categoryName,
                check,
              };
            });
      return { ...section, rows };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directory, drafts, okMenu]);

  const suggestions = sections.flatMap((s) =>
    s.rows
      .filter((r) => !r.hidden && r.check?.suggestion && !valueOf(s.id, r.key, r.id).trim())
      .map((r) => ({ section: s.id, key: r.key, id: r.check!.suggestion!.id })),
  );
  const problems = sections.reduce(
    (acc, s) => {
      for (const r of s.rows) {
        if (r.hidden || !r.check) continue;
        if (r.check.tone === "error") acc.errors += 1;
        if (r.check.tone === "warn") acc.warns += 1;
      }
      return acc;
    },
    { errors: 0, warns: 0 },
  );

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    try {
      const trimmed: IikoDirectoryPatch = {};
      for (const section of Object.keys(drafts) as Section[]) {
        trimmed[section] = Object.fromEntries(
          Object.entries(drafts[section] ?? {}).map(([key, value]) => [key, value.trim()]),
        );
      }
      setDirectory(await adminUpdateIikoDirectory(trimmed));
      setDrafts({});
      setMessage("Сохранено — id проставлены в карточках своей категории");
    } catch {
      setSaveError("Не удалось сохранить");
    } finally {
      setSaving(false);
    }
  }

  function renderRow(sectionId: Section, row: Row & { check: Check | null }) {
    const value = valueOf(sectionId, row.key, row.id);
    const invalid = value.trim() !== "" && !IIKO_ID_PATTERN.test(value.trim());
    const changed = drafts[sectionId]?.[row.key] !== undefined && value.trim() !== row.id;
    return (
      <li className={`admin-iiko-row${changed ? " is-changed" : ""}`} key={row.key}>
        <label className="admin-field admin-field--wide">
          <span className="admin-field__label">
            {row.label}
            {row.meta ? <span className="admin-iiko-row__count"> · {row.meta}</span> : null}
          </span>
          <input
            className="admin-field__input"
            placeholder="00000000-0000-0000-0000-000000000000"
            value={value}
            onChange={(event) => setValue(sectionId, row.key, event.target.value)}
          />
        </label>
        {invalid ? (
          <span className="admin-iiko-status admin-iiko-status--error">Не похоже на id iiko (ожидается UUID)</span>
        ) : row.check ? (
          <span className={`admin-iiko-status admin-iiko-status--${row.check.tone}`}>
            {row.check.tone === "ok" ? "✓ " : row.check.tone === "error" ? "✗ " : row.check.tone === "warn" ? "⚠ " : ""}
            {row.check.text}
            {row.check.suggestion && !value.trim() ? (
              <button
                type="button"
                className="admin-iiko-status__apply"
                onClick={() => setValue(sectionId, row.key, row.check!.suggestion!.id)}
              >
                Подставить: {row.check.suggestion.label}
              </button>
            ) : null}
          </span>
        ) : null}
        {changed ? <span className="admin-iiko-status admin-iiko-status--muted">изменено, не сохранено</span> : null}
      </li>
    );
  }

  function renderByCategory(sectionId: Section, rows: (Row & { check: Check | null })[]) {
    const byCat = new Map<string, (Row & { check: Check | null })[]>();
    for (const row of rows) byCat.set(row.categoryName, [...(byCat.get(row.categoryName) ?? []), row]);
    return [...byCat.entries()].map(([name, list]) => (
      <div className="admin-iiko-category" key={name}>
        <h3 className="admin-iiko-category__title">{name}</h3>
        <ul className="admin-iiko-list">{list.map((row) => renderRow(sectionId, row))}</ul>
      </div>
    ));
  }

  return (
    <div className="admin-page">
      <header className="admin-page__header">
        <div>
          <h1 className="admin-page__title">Справочник iiko</h1>
          <p className="admin-page__desc">
            Связь меню сайта с кассой iiko: id блюд, размеров, добавок и групп. Строки разбиты по категориям — у
            шаурмы и денера в iiko свои добавки и размеры, поэтому одинаковые названия могут иметь разные id, это
            нормально. Сохранение строки меняет только карточки этой строки.
          </p>
        </div>
      </header>

      <AdminIikoPriceSync
        onSynced={() => {
          void load();
          void verify();
        }}
      />

      <div className="admin-iiko-verify">
        <button
          type="button"
          className="admin-page__primary admin-page__primary--small"
          disabled={verifying}
          onClick={() => void verify()}
        >
          {verifying ? "Сверяю с iiko…" : "Сверить с iiko"}
        </button>
        {menu && menu.ok ? (
          <span className="admin-iiko-verify__info">
            Меню iiko «{menu.menuName}» · {new Date(menu.fetchedAt).toLocaleTimeString("ru-RU")} ·{" "}
            {problems.errors === 0 && problems.warns === 0 ? (
              <b className="admin-iiko-status--ok">всё привязано, цены совпадают</b>
            ) : (
              <b className="admin-iiko-status--warn">
                ошибок: {problems.errors}, предупреждений: {problems.warns}
              </b>
            )}
          </span>
        ) : menu && !menu.ok ? (
          <span className="admin-iiko-status admin-iiko-status--error">
            Не удалось сверить: {VERIFY_ERRORS[menu.error] ?? menu.error}
          </span>
        ) : null}
        {suggestions.length > 0 ? (
          <button
            type="button"
            className="admin-iiko-status__apply"
            onClick={() => {
              for (const s of suggestions) setValue(s.section, s.key, s.id);
            }}
          >
            Подставить все найденные ({suggestions.length})
          </button>
        ) : null}
      </div>
      <p className="admin-field__hint">
        Сверка только читает меню iiko — в iiko ничего не меняется. Изменения здесь сохраняются кнопкой внизу.
      </p>

      {message ? <p className="admin-page__toast">{message}</p> : null}
      {loading ? <p className="admin-page__loading">Загрузка…</p> : null}

      {sections.map((section) => {
        const visible = section.rows.filter((r) => !r.hidden);
        const hidden = section.rows.filter((r) => r.hidden);
        return (
          <section className="admin-iiko-section" key={section.id}>
            <h2 className="admin-iiko-section__title">{section.title}</h2>
            <p className="admin-field__hint">{section.hint}</p>
            {visible.length === 0 && hidden.length === 0 ? (
              <p className="admin-menu-panel__empty">Нет позиций.</p>
            ) : null}
            {renderByCategory(section.id, visible)}
            {hidden.length > 0 ? (
              <details className="admin-iiko-hidden">
                <summary>Только у скрытых товаров или скрытые добавки ({hidden.length}) — на сайте не видны</summary>
                {renderByCategory(section.id, hidden)}
              </details>
            ) : null}
          </section>
        );
      })}

      <AdminSaveBar dirty={dirty} saving={saving} error={saveError} onSave={() => void handleSave()} />
    </div>
  );
}
