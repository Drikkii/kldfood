import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { CookieConsentBanner } from "../components/CookieConsentBanner";
import { HeroSlider } from "../components/HeroSlider";
import { LocationPromptModal } from "../components/LocationPromptModal";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { useSession } from "../context/SessionContext";
import type { Location } from "../types/catalog";
import type { HeroSlide } from "../types/hero-slide";
import { getCachedHeroSlides, loadHeroSlides } from "../utils/load-hero-slides";
import { loadLocations } from "../utils/load-locations";

const FON33_URL = `${import.meta.env.BASE_URL}images/fon33.webp`;

export function AppLayout() {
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
    <div className="app-shell">
      <SiteHeader locations={locations} />
      <div
        className={`app-content${isHome ? "" : " app-content--page-bg"}`}
        style={isHome ? undefined : ({ "--ff-page-bg-url": `url(${FON33_URL})` } as CSSProperties)}
      >
        {isHome ? <HeroSlider slides={heroSlides} /> : null}
        <main className={`app-main${isHome ? " app-main--home" : ""}`}>
          <Outlet />
        </main>
      </div>
      <SiteFooter />
      <LocationPromptModal
        open={locationPromptOpen}
        onClose={cancelPendingAdd}
        locations={locations}
      />
      <CookieConsentBanner />
    </div>
  );
}
