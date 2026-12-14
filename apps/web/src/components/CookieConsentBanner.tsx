import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getCookieConsent, setCookieConsent } from "../utils/cookie-consent";
import { loadYandexMetrika } from "../utils/yandex-metrika";

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const consent = getCookieConsent();
    if (consent === "accepted") {
      loadYandexMetrika();
      return;
    }
    if (consent === null) setVisible(true);
  }, []);

  function accept() {
    setCookieConsent("accepted");
    loadYandexMetrika();
    setVisible(false);
  }

  function decline() {
    setCookieConsent("declined");
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="cookie-consent" role="dialog" aria-label="Уведомление об использовании cookies">
      <p className="cookie-consent__text">
        Мы используем cookies, чтобы сайт работал корректно и мы могли улучшать сервис. Подробнее — в{" "}
        <Link to="/privacy">политике конфиденциальности</Link>.
      </p>
      <div className="cookie-consent__actions">
        <button type="button" className="cookie-consent__decline" onClick={decline}>
          Отклонить
        </button>
        <button type="button" className="cookie-consent__accept" onClick={accept}>
          Принять
        </button>
      </div>
    </div>
  );
}
