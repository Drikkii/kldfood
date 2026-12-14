import { useCallback, useEffect, useState } from "react";
import {
  adminFetchPriceSyncLog,
  adminRunPriceSync,
  type PriceSyncLog,
  type PriceSyncResult,
} from "../../api/admin-menu-client";

/**
 * Синхронизация цен с iiko (2026-12-14): сервер сам раз в 15 минут берёт цены из меню iiko «сайт»
 * (cron хостинга), здесь — ручной запуск и журнал «что и когда поменялось».
 */

const ERRORS: Record<string, string> = {
  iiko_not_configured: "на сервере не заданы ключи iiko",
  no_organization: "у точки не указан id организации iiko",
  no_external_menu: "к интеграции iiko не привязано внешнее меню",
  iiko_request_failed: "iiko не ответил",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

const SOURCE: Record<string, string> = { cron: "авто", admin: "вручную", order: "перед заказом" };
const sourceLabel = (s: string) => SOURCE[s] ?? s;

const rub = (v: number | null) => (v === null || v === undefined ? "—" : `${v} ₽`);

export function AdminIikoPriceSync({ onSynced }: { onSynced?: () => void }) {
  const [log, setLog] = useState<PriceSyncLog | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<PriceSyncResult | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    try {
      setLog(await adminFetchPriceSyncLog());
    } catch {
      setLog({ lastRun: null, entries: [] });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run() {
    setRunning(true);
    setResult(null);
    try {
      const r = await adminRunPriceSync();
      setResult(r.result);
      setLog(r.log);
      if (r.result.ok && r.result.changes.length) onSynced?.();
    } catch {
      setResult({ ok: false, error: "iiko_request_failed", changes: [], skipped: [], at: new Date().toISOString() });
    } finally {
      setRunning(false);
    }
  }

  const last = log?.lastRun;
  const entries = log?.entries ?? [];
  const visible = showAll ? entries.slice(0, 50) : entries.slice(0, 5);

  return (
    <section className="admin-price-sync">
      <div className="admin-price-sync__head">
        <h2 className="admin-price-sync__title">Цены из iiko</h2>
        <details className="admin-price-sync__help">
          <summary title="Как это работает">?</summary>
          <p className="admin-field__hint">
            Цены на сайте берутся из меню iiko «сайт» автоматически, раз в 15 минут и перед каждым заказом. Меняются
            только цены привязанных позиций (размеры, блюда, добавки) — названия, фото и видимость не трогаются.
            Покупателю, у которого товар уже в корзине, сайт покажет «Цены обновились» до оплаты.
          </p>
        </details>
      </div>
      <div className="admin-price-sync__bar">
        <button
          type="button"
          className="admin-page__primary admin-page__primary--small"
          disabled={running}
          onClick={() => void run()}
        >
          {running ? "Синхронизирую…" : "Синхронизировать сейчас"}
        </button>
        {last ? (
          <span className="admin-price-sync__last">
            Последняя проверка: {when(last.at)} ({sourceLabel(last.source)}) —{" "}
            {last.ok ? (
              last.changed ? (
                <b className="admin-iiko-status--warn">обновлено цен: {last.changed}</b>
              ) : (
                <b className="admin-iiko-status--ok">цены совпадают</b>
              )
            ) : (
              <b className="admin-iiko-status--error">ошибка: {ERRORS[last.error ?? ""] ?? last.error}</b>
            )}
          </span>
        ) : (
          <span className="admin-price-sync__last">Синхронизация ещё не запускалась</span>
        )}
      </div>
      {result ? (
        <p className={`admin-iiko-status admin-iiko-status--${result.ok ? "ok" : "error"}`}>
          {result.ok
            ? result.changes.length
              ? `Обновлено цен: ${result.changes.length}`
              : "Всё актуально — цены совпадают с iiko"
            : `Не получилось: ${ERRORS[result.error ?? ""] ?? result.error}`}
          {result.ok && result.skipped.length ? ` · пропущено (в iiko нет цены): ${result.skipped.length}` : ""}
        </p>
      ) : null}
      {entries.length > 0 ? (
        // Журнал свёрнут — открывается по клику (2026-12-14)
        <details className="admin-price-sync__journal">
          <summary>Журнал изменений ({entries.length})</summary>
          <ul className="admin-price-sync__log">
            {visible.map((e) => (
              <li key={e.at}>
                <span className="admin-price-sync__when">
                  {when(e.at)} · {sourceLabel(e.source)}
                </span>
                <ul>
                  {e.changes.map((c, i) => (
                    <li key={i}>
                      {c.product} — {c.what}: {rub(c.from)} → <b>{rub(c.to)}</b>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          {entries.length > 5 ? (
            <button type="button" className="admin-iiko-status__apply" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Свернуть" : `Показать ещё (${Math.min(entries.length, 50) - 5})`}
            </button>
          ) : null}
        </details>
      ) : null}
    </section>
  );
}
