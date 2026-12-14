const STORAGE_KEY = "ff_cookie_consent";
const CONSENT_EVENT = "ff-cookie-consent-change";

export type CookieConsentValue = "accepted" | "declined";

export function getCookieConsent(): CookieConsentValue | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === "accepted" || raw === "declined" ? raw : null;
  } catch {
    return null;
  }
}

export function setCookieConsent(value: CookieConsentValue) {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // localStorage недоступен (приватный режим и т.п.) — просто не запоминаем выбор
  }
  window.dispatchEvent(new CustomEvent<CookieConsentValue>(CONSENT_EVENT, { detail: value }));
}

/** Подписка на изменение согласия (например, чтобы включить аналитику сразу после клика). */
export function onCookieConsentChange(handler: (value: CookieConsentValue) => void) {
  const listener = (event: Event) => {
    handler((event as CustomEvent<CookieConsentValue>).detail);
  };
  window.addEventListener(CONSENT_EVENT, listener);
  return () => window.removeEventListener(CONSENT_EVENT, listener);
}
