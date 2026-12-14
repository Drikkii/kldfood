const METRIKA_ID = import.meta.env.VITE_YANDEX_METRIKA_ID as string | undefined;

type YmQueue = ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number };

declare global {
  interface Window {
    ym?: YmQueue;
  }
}

let loaded = false;

/** Подключает Яндекс.Метрику. Вызывать только после согласия пользователя на куки. */
export function loadYandexMetrika() {
  if (loaded || !METRIKA_ID) return;
  loaded = true;

  const counterId = Number(METRIKA_ID);

  const ym: YmQueue = (...args: unknown[]) => {
    (ym.a ??= []).push(args);
  };
  ym.l = Date.now();
  window.ym = ym;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://mc.yandex.ru/metrika/tag.js";
  document.head.appendChild(script);

  window.ym(counterId, "init", {
    clickmap: true,
    trackLinks: true,
    accurateTrackBounce: true,
  });
}
