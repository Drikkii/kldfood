import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ReviewsSection } from "../components/ReviewsSection";
import { DONER_ICON_URL, SHAWERMA_ICON_URL } from "../data/brand-assets";

const MASCOT_IMAGE = `${import.meta.env.BASE_URL}images/brand/okompanii.webp`;
const ABOUT_STORY_IMAGE = `${import.meta.env.BASE_URL}images/products/lavashdog-sausage.webp`;
import { ABOUT_CITY, ABOUT_STATS, ABOUT_VALUES, type AboutValue } from "../data/about";
import type { Location } from "../types/catalog";
import { loadLocations } from "../utils/load-locations";

const PHONE_DISPLAY = "+7 (4012) 555-00-00";
const PHONE_HREF = "tel:+74012555000";

function ValueIcon({ id }: { id: AboutValue["id"] }) {
  if (id === "fire") {
    return (
      <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
        <path
          d="M24 6c2 6-4 8-4 14 0 4 3 6 3 6s-6-1-6-8c-3 3-4 7-4 10 0 7 5 12 11 12s11-5 11-12c0-9-6-12-6-18 0-2 1-3 1-3s-4 1-6-1z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (id === "fresh") {
    return (
      <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
        <path
          d="M12 26c0-9 7-16 16-16 1 9-6 16-16 16z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M14 26c0 8 4 14 10 14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === "fast") {
    return (
      <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
        <circle cx="24" cy="24" r="16" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <path d="M24 14v10l7 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <path
        d="M24 6C15 6 9 12 9 20c0 12 15 22 15 22s15-10 15-22c0-8-6-14-15-14z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="20" r="4" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}

export function AboutPage() {
  const [locations, setLocations] = useState<Location[]>([]);

  useEffect(() => {
    void loadLocations().then(setLocations);
  }, []);

  return (
    <div className="about-page">
      <nav className="about-page__crumbs" aria-label="Навигация">
        <Link to="/">Главная</Link>
        <span aria-hidden="true">/</span>
        <span>О компании</span>
      </nav>

      <header className="about-page__hero">
        <div className="about-page__hero-card">
          <div className="about-page__hero-media">
            <img
              src={MASCOT_IMAGE}
              alt="Логотип FIRE FOOD в интерьере"
              className="about-page__hero-img"
              loading="eager"
              fetchPriority="high"
            />
          </div>

          <div className="about-page__hero-content">
            <p className="about-page__eyebrow">{ABOUT_CITY}</p>
            <h1 className="about-page__title">О компании</h1>
            <p className="about-page__lead">
              <span className="about-page__brand-mark">
                <span>FIRE</span> <span>FOOD</span>
              </span>{" "}
              — шаурма и денер на открытом огне. Готовим сами, доставляем сами, отвечаем за каждую
              порцию.
            </p>
            <div className="about-page__hero-actions">
              <Link to="/" className="about-page__hero-cta">
                Смотреть меню
              </Link>
              <a className="about-page__hero-phone" href={PHONE_HREF}>
                {PHONE_DISPLAY}
              </a>
            </div>
          </div>
        </div>
      </header>

      <section className="about-page__stats" aria-label="Цифры">
        {ABOUT_STATS.map((stat) => (
          <article key={stat.id} className="about-stat">
            <span className="about-stat__value">{stat.value}</span>
            <span className="about-stat__label">{stat.label}</span>
          </article>
        ))}
      </section>

      <section className="about-page__story">
        <div className="about-page__story-media">
          <img src={ABOUT_STORY_IMAGE} alt="Денер в лаваше на открытом огне" className="about-page__story-img" loading="lazy" />
        </div>
        <div className="about-page__story-content">
          <p className="about-page__eyebrow">Наша история</p>
          <h2 className="about-page__section-title">Начали с одной точки — остались верны огню</h2>
          <p className="about-page__story-text">
            Всё начиналось с одной точки на Ленинском проспекте: своя рецептура соусов, мясо на
            открытом огне и никакой заморозки готовых блюд. Сегодня FIRE FOOD — в ТРЦ «Европа» в
            Калининграде, но принцип тот же — если бы сами не ели то, что готовим, не продавали бы
            это вам.
          </p>
          <p className="about-page__story-text">
            Мы специализируемся на шаурме и денере: классика, острые версии, веганские варианты и
            сытные миксы. Каждое блюдо можно собрать под себя — с составом и весом, которые видно
            сразу, без мелкого шрифта.
          </p>
        </div>
      </section>

      <section className="about-page__values" aria-label="На чём мы стоим">
        <div className="about-page__section-head">
          <h2 className="about-page__section-title">На чём мы стоим</h2>
        </div>
        <div className="about-page__values-grid">
          {ABOUT_VALUES.map((value) => (
            <article key={value.id} className="about-value">
              <span className="about-value__icon">
                <ValueIcon id={value.id} />
              </span>
              <h3 className="about-value__title">{value.title}</h3>
              <p className="about-value__text">{value.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="about-page__locations">
        <div className="about-page__section-head">
          <h2 className="about-page__section-title">Наши точки</h2>
          <span className="about-page__section-badge">{locations.length || 3} в Калининграде</span>
        </div>
        <div className="about-page__locations-grid">
          {locations.map((loc) => (
            <article key={loc.id} className="about-location">
              <h3 className="about-location__name">{loc.name}</h3>
              <p className="about-location__address">{loc.address}</p>
              <p className="about-location__hours">{loc.workHours}</p>
              <p className="about-location__modes">
                {loc.pickup ? "Самовывоз" : null}
                {loc.pickup && loc.delivery ? " · " : null}
                {loc.delivery ? "Доставка" : null}
              </p>
            </article>
          ))}
        </div>
        <Link to="/location" className="about-page__locations-link">
          Выбрать точку и способ получения
        </Link>
      </section>

      <ReviewsSection />

      <section className="about-page__cta">
        <div className="about-page__cta-content">
          <h2 className="about-page__section-title">Проголодались?</h2>
          <p className="about-page__story-text">Меню уже ждёт — от классики до острых новинок.</p>
          <Link to="/" className="about-page__hero-cta">
            Перейти в меню
          </Link>
        </div>
        <div className="about-page__decor" aria-hidden="true">
          <img src={DONER_ICON_URL} alt="" className="about-page__decor-img about-page__decor-img--doner" />
          <img
            src={SHAWERMA_ICON_URL}
            alt=""
            className="about-page__decor-img about-page__decor-img--shawarma"
          />
        </div>
      </section>
    </div>
  );
}
