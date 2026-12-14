import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../context/SessionContext";
import type { Fulfillment, Location } from "../types/catalog";
import { BurgerMenu } from "./BurgerMenu2";
import { LocationSelect } from "./LocationSelect2";

const PHONE_DISPLAY = "+7 (4012) 555-00-00";
const PHONE_HREF = "tel:+74012555000";
const BANNER_URL = `${import.meta.env.BASE_URL}images/shapka.webp`;
/*
 * Баннер растягивается на всю ширину экрана (см. .tpl2-banner__img в
 * home2.css) — на телефоне это 400px, на широком мониторе больше 2500px.
 * Один файл не может быть одновременно лёгким для мобилки и чётким на
 * десктопе, поэтому даём браузеру выбрать нужный размер через srcset.
 */
const BANNER_SRCSET = [500, 900, 1400, 2000, 2600]
  .map((w) => `${import.meta.env.BASE_URL}images/shapka-${w}.webp ${w}w`)
  .join(", ");
const YANDEX_DELIVERY_URL = "https://eda.yandex.ru/moscow?shippingType=delivery";

function IconPhone() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.07 21 3 13.93 3 5a1 1 0 011-1h3.47a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.17 2.2z"
      />
    </svg>
  );
}

type SiteHeaderProps = {
  locations: Location[];
};

export function SiteHeader({ locations }: SiteHeaderProps) {
  const { fulfillment, location, setFulfillment, setLocation } = useSession();
  const [burgerOpen, setBurgerOpen] = useState(false);

  const availableLocations = useMemo(
    () =>
      locations.filter((loc) => (fulfillment === "pickup" ? loc.pickup : loc.delivery)),
    [locations, fulfillment],
  );

  useEffect(() => {
    if (locations.length === 0) return;

    // Доставки ни у одной точки нет (2026-12-13) — сохранённый в браузере режим «доставка» сбрасываем.
    if (fulfillment === "delivery" && !locations.some((l) => l.delivery)) {
      setFulfillment("pickup");
      return;
    }

    // Точка одна — выбираем её сами (и вместо старой сохранённой: корзина переедет в setLocation).
    const only = availableLocations.length === 1 ? availableLocations[0] : null;
    if (!location) {
      if (only) setLocation(only);
      return;
    }

    const stillValid = availableLocations.some((l) => l.id === location.id);
    if (!stillValid) {
      setLocation(only);
      return;
    }

    const fresh = locations.find((l) => l.id === location.id);
    if (
      fresh &&
      (fresh.name !== location.name ||
        fresh.address !== location.address ||
        fresh.workHours !== location.workHours)
    ) {
      setLocation(fresh);
    }
  }, [locations, availableLocations, location, setLocation, fulfillment, setFulfillment]);

  function onFulfillmentChange(next: Fulfillment) {
    if (next === "delivery") {
      window.open(YANDEX_DELIVERY_URL, "_blank", "noopener,noreferrer");
      return;
    }
    setFulfillment(next);
  }

  return (
    <>
      <Link to="/" className="tpl2-banner" aria-label="FIRE FOOD — на главную">
        <img
          className="tpl2-banner__img"
          src={BANNER_URL}
          srcSet={BANNER_SRCSET}
          sizes="100vw"
          fetchPriority="high"
          alt="FIRE FOOD"
        />
      </Link>

      <header className="site-header">
        <div className="site-header__inner">
          <div className="site-header__left">
            <button
              type="button"
              className="site-header__burger"
              aria-label="Открыть меню"
              aria-expanded={burgerOpen}
              onClick={() => setBurgerOpen(true)}
            >
              <span />
              <span />
              <span />
            </button>

            <div
              className="site-header__fulfillment"
              role="group"
              aria-label="Способ получения"
              data-active={fulfillment}
            >
              <button
                type="button"
                className={`site-header__pill${fulfillment === "pickup" ? " is-active" : ""}`}
                onClick={() => onFulfillmentChange("pickup")}
              >
                Самовывоз
              </button>
              <button
                type="button"
                className={`site-header__pill${fulfillment === "delivery" ? " is-active" : ""}`}
                onClick={() => onFulfillmentChange("delivery")}
              >
                Доставка
              </button>
            </div>
          </div>

          <div className="site-header__center">
            <LocationSelect
              className="site-header__location tpl2-location"
              locations={locations}
              fulfillment={fulfillment}
              location={location}
              onChange={setLocation}
            />
          </div>

          <div className="site-header__right">
            <a className="site-header__phone site-header__phone--desktop" href={PHONE_HREF}>
              <span className="tpl2-phone-icon" aria-hidden="true">
                <IconPhone />
              </span>
              {PHONE_DISPLAY}
            </a>

            <a
              className="site-header__phone site-header__phone--mobile"
              href={PHONE_HREF}
              aria-label={`Позвонить: ${PHONE_DISPLAY}`}
            >
              <IconPhone />
            </a>

            <button type="button" className="site-header__login">
              Вход
            </button>
          </div>
        </div>
      </header>

      <BurgerMenu open={burgerOpen} onClose={() => setBurgerOpen(false)} />
    </>
  );
}
