import { useEffect, useRef, useState } from "react";
import {
  FaArrowRight,
  FaBars,
  FaCheck,
  FaDownload,
  FaGlobe,
  FaMoon,
  FaSun,
  FaTimes,
} from "react-icons/fa";
import { Link, NavLink, useLocation } from "react-router-dom";
import { AiAssistantProvider } from "../components/AiAssistant/AiAssistantContext";
import AiAssistantDrawer from "../components/AiAssistant/AiAssistantDrawer";
import CopyrightNoticeModal, {
  isCopyrightAcknowledged,
  persistCopyrightAcknowledged,
} from "../components/CopyrightNotice/CopyrightNoticeModal";
import FloatingSupportDock from "../components/FloatingSupportDock/FloatingSupportDock";
import { useI18n } from "../i18n/I18nContext";
import { trackPageView } from "../utils/analytics";
import "./MainLayout.scss";

export const PALETTES = [
  {
    id: "vermilion",
    swatch: "#e04819",
    themeColor: "#f8f7f4",
    darkThemeColor: "#0d0e0d",
  },
  {
    id: "emerald",
    swatch: "#0d8a5f",
    themeColor: "#f8f7f4",
    darkThemeColor: "#0d0e0d",
  },
  {
    id: "amber",
    swatch: "#c97a10",
    themeColor: "#f8f7f4",
    darkThemeColor: "#0d0e0d",
  },
  {
    id: "cobalt",
    swatch: "#1d5bd6",
    themeColor: "#f8f7f4",
    darkThemeColor: "#0d0e0d",
  },
  {
    id: "crimson",
    swatch: "#c8234b",
    themeColor: "#f8f7f4",
    darkThemeColor: "#0d0e0d",
  },
];

const ROUTE_TITLE_KEYS = {
  "/": "meta.routeTitles.home",
  "/download/tiktok": "meta.routeTitles.tiktok",
  "/download/facebook": "meta.routeTitles.facebook",
  "/download/instagram": "meta.routeTitles.instagram",
  "/download/capcut": "meta.routeTitles.capcut",
  "/download/youtube": "meta.routeTitles.youtube",
  "/guide": "meta.routeTitles.guide",
  "/admin": "meta.routeTitles.adminAnalytics",
  "/admin/analytics": "meta.routeTitles.adminAnalytics",
};

const VALID_PALETTE_IDS = new Set(PALETTES.map((p) => p.id));
const THEME_STORAGE_KEY = "theme:mode:v2";

export default function MainLayout({ children }) {
  const location = useLocation();
  const { lang, setLang, language, languages, t } = useI18n();
  const paletteRef = useRef(null);
  const langRef = useRef(null);

  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "dark") return true;
      if (saved === "light") return false;
    } catch {
      /* Storage can be disabled. */
    }
    return false;
  });

  const [palette, setPalette] = useState(() => {
    try {
      const saved = localStorage.getItem("theme:palette");
      if (saved && VALID_PALETTE_IDS.has(saved)) return saved;
    } catch {
      /* Storage can be disabled. */
    }
    return "vermilion";
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [copyrightOpen, setCopyrightOpen] = useState(
    () => !isCopyrightAcknowledged()
  );

  const handleCloseCopyright = () => {
    persistCopyrightAcknowledged();
    setCopyrightOpen(false);
  };

  const navItems = [
    [t("nav.home"), "/"],
    ["TikTok", "/download/tiktok"],
    ["Facebook", "/download/facebook"],
    ["Instagram", "/download/instagram"],
    ["CapCut", "/download/capcut"],
    ["YouTube", "/download/youtube"],
    [t("nav.guide"), "/guide"],
  ];

  const activePalette =
    PALETTES.find((p) => p.id === palette) || PALETTES[0];
  const activePaletteName = t(`palettes.${activePalette.id}`);

  useEffect(() => {
    document.body.classList.toggle("dark-mode", dark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
    } catch {
      /* Optional preference. */
    }
  }, [dark]);

  useEffect(() => {
    document.documentElement.dataset.palette = palette;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && activePalette) {
      meta.setAttribute(
        "content",
        dark ? activePalette.darkThemeColor : activePalette.themeColor
      );
    }
    try {
      localStorage.setItem("theme:palette", palette);
    } catch {
      /* Optional preference. */
    }
  }, [palette, activePalette, dark]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setMenuOpen(false);
    setPaletteOpen(false);
    setLangOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    const titleKey =
      ROUTE_TITLE_KEYS[location.pathname] || "meta.routeTitles.notFound";
    document.title = t(titleKey);
  }, [location.pathname, lang, t]);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 12);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia?.("(min-width: 901px)");
    const handleMedia = (e) => {
      if (e.matches) setMenuOpen(false);
    };
    mq?.addEventListener?.("change", handleMedia);
    return () => {
      mq?.removeEventListener?.("change", handleMedia);
    };
  }, []);

  // Only attach global Escape & outside-click listeners while a popover or mobile drawer is open
  const hasOpenOverlay = menuOpen || paletteOpen || langOpen;
  useEffect(() => {
    if (!hasOpenOverlay) return undefined;
    const handleKey = (e) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setPaletteOpen(false);
        setLangOpen(false);
      }
    };
    const handlePointerDown = (e) => {
      if (paletteRef.current && !paletteRef.current.contains(e.target)) {
        setPaletteOpen(false);
      }
      if (langRef.current && !langRef.current.contains(e.target)) {
        setLangOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [hasOpenOverlay]);

  return (
    <AiAssistantProvider>
      <div
        className={"ts-shell" + (dark ? " dark-mode" : "")}
        data-palette={palette}
      >
      <a className="ts-skip" href="#vd-content">
        {t("nav.skipToContent")}
      </a>

      <header
        className={
          "ts-header" +
          (scrolled ? " is-scrolled" : "") +
          (menuOpen ? " is-open" : "")
        }
      >
        <div className="ts-wrap ts-header-inner">
          <Link className="ts-brand" to="/" aria-label="Nhdinh Downloader">
            <span className="ts-brand-mark" aria-hidden="true">
              <FaDownload />
            </span>
            <span className="ts-brand-text">
              <span className="ts-brand-name">Nhdinh</span>
              <span className="ts-brand-tag">STUDIO</span>
            </span>
          </Link>

          <nav className="ts-nav-links" aria-label={t("nav.mainNav")}>
            {navItems.map(([label, path]) => (
              <NavLink end={path === "/"} key={path} to={path}>
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="ts-nav-right">
            {/* Multi-Language Switcher */}
            <div className="ts-lang-anchor" ref={langRef}>
              <button
                type="button"
                className="ts-lang-btn"
                onClick={() => {
                  setLangOpen((prev) => !prev);
                  setPaletteOpen(false);
                }}
                aria-label={t("nav.changeLanguage")}
                aria-haspopup="menu"
                aria-expanded={langOpen}
                title={`${t("nav.languageHeading")}: ${language.nativeName}`}
              >
                <FaGlobe size={13} aria-hidden="true" />
                <span>{language.short}</span>
              </button>

              {langOpen && (
                <div
                  className="ts-lang-popover"
                  role="menu"
                  aria-label={t("nav.languageHeading")}
                >
                  <p className="ts-palette-heading">{t("nav.languageHeading")}</p>
                  {languages.map((item) => {
                    const active = item.code === lang;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        className={
                          "ts-palette-option ts-lang-option" +
                          (active ? " is-active" : "")
                        }
                        onClick={() => {
                          setLang(item.code);
                          setLangOpen(false);
                        }}
                      >
                        <span className="ts-lang-code">{item.short}</span>
                        <span className="ts-palette-name">
                          {item.nativeName}
                        </span>
                        {active && (
                          <FaCheck
                            size={11}
                            className="ts-palette-check"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Signal Accent Palette Switcher */}
            <div className="ts-palette-anchor" ref={paletteRef}>
              <button
                type="button"
                className="ts-icon-btn ts-palette-btn"
                onClick={() => {
                  setPaletteOpen((prev) => !prev);
                  setLangOpen(false);
                }}
                aria-label={t("nav.changePalette")}
                aria-haspopup="menu"
                aria-expanded={paletteOpen}
                title={`${t("nav.paletteHeading")}: ${activePaletteName}`}
              >
                <span
                  className="ts-palette-orb"
                  style={{ background: activePalette.swatch }}
                  aria-hidden="true"
                />
              </button>

              {paletteOpen && (
                <div
                  className="ts-palette-popover"
                  role="menu"
                  aria-label={t("nav.paletteHeading")}
                >
                  <p className="ts-palette-heading">
                    {t("nav.paletteHeading")}
                  </p>
                  {PALETTES.map((item) => {
                    const active = item.id === palette;
                    const name = t(`palettes.${item.id}`);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        className={
                          "ts-palette-option" + (active ? " is-active" : "")
                        }
                        onClick={() => {
                          setPalette(item.id);
                          setPaletteOpen(false);
                        }}
                      >
                        <span
                          className="ts-palette-dot"
                          style={{ background: item.swatch }}
                          aria-hidden="true"
                        />
                        <span className="ts-palette-name">{name}</span>
                        {active && (
                          <FaCheck
                            size={11}
                            className="ts-palette-check"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              className="ts-icon-btn"
              onClick={() => setDark((prev) => !prev)}
              aria-label={
                dark ? t("nav.switchToLight") : t("nav.switchToDark")
              }
              title={dark ? t("nav.lightModeTitle") : t("nav.darkModeTitle")}
            >
              {dark ? <FaSun /> : <FaMoon />}
            </button>

            <Link
              className="ts-btn ts-btn-accent ts-nav-cta"
              to="/download/tiktok"
            >
              <span>{t("nav.downloadNow")}</span>
              <FaArrowRight size={11} aria-hidden="true" />
            </Link>

            <button
              type="button"
              className="ts-menu-btn"
              aria-label={menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
              aria-expanded={menuOpen}
              aria-controls="ts-mobile-drawer"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? <FaTimes /> : <FaBars />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <>
            <div
              className="ts-drawer-backdrop"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              id="ts-mobile-drawer"
              className="ts-mobile-drawer"
              role="dialog"
              aria-label={t("nav.mobileMenu")}
            >
              <nav className="ts-mobile-links" aria-label={t("nav.mobileNav")}>
                {navItems.map(([label, path]) => (
                  <NavLink
                    end={path === "/"}
                    key={path}
                    to={path}
                    onClick={() => setMenuOpen(false)}
                  >
                    {label}
                  </NavLink>
                ))}
              </nav>

              <div className="ts-mobile-langs">
                <span className="ts-mobile-pal-label">
                  {t("nav.languageHeading")}
                </span>
                <div className="ts-mobile-lang-grid">
                  {languages.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      className={
                        "ts-mobile-lang-chip" +
                        (item.code === lang ? " is-active" : "")
                      }
                      aria-label={t("nav.selectLanguage", {
                        name: item.nativeName,
                      })}
                      aria-pressed={item.code === lang}
                      onClick={() => setLang(item.code)}
                    >
                      {item.short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ts-mobile-palettes">
                <span className="ts-mobile-pal-label">
                  {t("nav.paletteHeading")}
                </span>
                <div className="ts-mobile-swatches">
                  {PALETTES.map((item) => {
                    const name = t(`palettes.${item.id}`);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={
                          "ts-mobile-swatch" +
                          (item.id === palette ? " is-active" : "")
                        }
                        style={{ background: item.swatch }}
                        aria-label={t("nav.selectPalette", { name })}
                        aria-pressed={item.id === palette}
                        onClick={() => setPalette(item.id)}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="ts-mobile-foot">
                <Link
                  className="ts-btn ts-btn-accent"
                  to="/download/tiktok"
                  onClick={() => setMenuOpen(false)}
                >
                  <FaDownload aria-hidden="true" />
                  <span>{t("nav.startDownload")}</span>
                </Link>
              </div>
            </div>
          </>
        )}
      </header>

      <main id="vd-content" tabIndex={-1} className="ts-main">
        <div key={location.pathname} className="ts-route-stage">
          {children}
        </div>
      </main>

      <footer className="ts-footer">
        <div className="ts-footer-rule" aria-hidden="true" />
        <div className="ts-footer-body">
          <div className="ts-wrap ts-footer-grid">
            <div className="ts-foot-cta">
              <p className="ts-foot-eyebrow">{t("footer.eyebrow")}</p>
              <h2>{t("footer.heading")}</h2>
              <p className="ts-foot-desc">{t("footer.desc")}</p>
              <div className="ts-foot-actions">
                <Link className="ts-btn ts-btn-accent" to="/download/tiktok">
                  <span>{t("footer.openTiktok")}</span>
                  <FaArrowRight size={12} aria-hidden="true" />
                </Link>
                <Link className="ts-foot-ghost" to="/guide">
                  {t("footer.viewGuide")}
                </Link>
              </div>
            </div>

            <div className="ts-foot-cols">
              <nav
                aria-label={t("footer.platformsHeading")}
                className="ts-foot-col"
              >
                <h3>{t("footer.platformsHeading")}</h3>
                <ul>
                  <li>
                    <Link to="/download/tiktok">{t("footer.tiktokLink")}</Link>
                  </li>
                  <li>
                    <Link to="/download/facebook">
                      {t("footer.facebookLink")}
                    </Link>
                  </li>
                  <li>
                    <Link to="/download/instagram">
                      {t("footer.instagramLink")}
                    </Link>
                  </li>
                  <li>
                    <Link to="/download/capcut">{t("footer.capcutLink")}</Link>
                  </li>
                  <li>
                    <Link to="/download/youtube">{t("footer.youtubeLink")}</Link>
                  </li>
                </ul>
              </nav>

              <nav
                aria-label={t("footer.resourcesHeading")}
                className="ts-foot-col"
              >
                <h3>{t("footer.resourcesHeading")}</h3>
                <ul>
                  <li>
                    <Link to="/">{t("footer.homeLink")}</Link>
                  </li>
                  <li>
                    <Link to="/guide">{t("footer.guideLink")}</Link>
                  </li>
                  <li>
                    <Link to="/guide#luu-y">{t("footer.copyrightLink")}</Link>
                  </li>
                  <li>
                    <Link to="/admin/analytics">{t("footer.adminLink")}</Link>
                  </li>
                </ul>
              </nav>
            </div>
          </div>

          <div className="ts-wrap ts-foot-meta">
            <span>© {new Date().getFullYear()} Nhdinh Downloader</span>
            <span>{t("footer.disclaimer")}</span>
          </div>

          <div className="ts-wordmark-wrap" aria-hidden="true">
            <div className="ts-fs-word">NHDINH</div>
          </div>
        </div>
      </footer>

        <CopyrightNoticeModal
          open={copyrightOpen && !location.pathname.startsWith("/admin")}
          onClose={handleCloseCopyright}
        />

        <FloatingSupportDock />
        <AiAssistantDrawer />
      </div>
    </AiAssistantProvider>
  );
}
