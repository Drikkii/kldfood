import { Suspense, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { HeroSlider } from "./HeroSlider2";
import { LazyCookieConsentBanner, LazyLocationPromptModal } from "./lazy-parts";
import { SiteFooter } from "./SiteFooter2";
import { SiteHeader } from "./SiteHeader2";
import "./home2.css";
import { useSession } from "../context/SessionContext";
import type { Location } from "../types/catalog";
import type { HeroSlide } from "../types/hero-slide";
import { getCachedHeroSlides, loadHeroSlides } from "../utils/load-hero-slides";
import { loadLocations } from "../utils/load-locations";

const FON33_URL = `${import.meta.env.BASE_URL}images/fon33.webp`;

/**
 * Основной шаблон сайта (бывший "второй/экспериментальный" — теперь на
 * нём весь сайт, /classic хранит архив прежнего дизайна на AppLayout).
 * Точечные визуальные отличия добавляются в home2.css под селектором
 * .tpl2-root, поэтому не нужно дублировать всю CSS ради одной правки.
 */
export function Home2Layout() {
  const { locationPromptOpen, cancelPendingAdd } = useSession();
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  const [locations, setLocations] = useState<Location[]>([]);
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>(getCachedHeroSlides);

  useEffect(() => {
    loadLocations().then(setLocations);
  }, []);

  useEffect(() => {
    loadHeroSlides().then(setHeroSlides);
  }, []);

  return (
    <div className="app-shell tpl2-root">
      <SiteHeader locations={locations} />
      <div
        className="app-content app-content--page-bg"
        style={{ "--ff-page-bg-url": `url(${FON33_URL})` } as CSSProperties}
      >
        {isHome ? <HeroSlider slides={heroSlides} /> : null}
        <main className={`app-main${isHome ? " app-main--home" : ""}`}>
          <Outlet />
        </main>
      </div>
      <SiteFooter />
      <Suspense fallback={null}>
        {locationPromptOpen ? (
          <LazyLocationPromptModal open onClose={cancelPendingAdd} locations={locations} />
        ) : null}
        <LazyCookieConsentBanner />
      </Suspense>
    </div>
  );
}
