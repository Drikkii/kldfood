import { Link } from "react-router-dom";
import { SITE_LINKS } from "../data/site-links";
import { SiteSocialLinks } from "./SiteSocialLinks2";

const FOOTER_BG_URL = `${import.meta.env.BASE_URL}images/footer.webp`;

export function SiteFooter() {
  return (
    <footer className="site-footer" style={{ backgroundImage: `url(${FOOTER_BG_URL})` }}>
      <div className="site-footer__inner">
        <span className="site-footer__copy">© 2026 FIRE FOOD</span>
        <Link to="/privacy" className="site-footer__policy">
          Политика конфиденциальности
        </Link>

        <SiteSocialLinks />

        <a
          href={SITE_LINKS.drikkiTelegram}
          className="site-footer__credit"
          target="_blank"
          rel="noopener noreferrer"
        >
          Made by <span className="site-footer__credit-name">Drikki</span>
        </a>
      </div>
    </footer>
  );
}
