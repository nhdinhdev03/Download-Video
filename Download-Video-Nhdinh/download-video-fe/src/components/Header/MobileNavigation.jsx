import { useEffect, useRef, useState } from "react";
import {
  FaBookOpen,
  FaChevronDown,
  FaCompass,
  FaHistory,
  FaHome,
  FaRobot,
  FaTachometerAlt,
} from "react-icons/fa";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  HEADER_TOOL_ITEMS,
  PALETTES,
  PLATFORM_NAV_ITEMS,
} from "../../config/navigation";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { useScrollLock } from "../../hooks/useScrollLock";
import { useI18n } from "../../i18n/I18nContext";

const TOOL_ICONS = {
  history: FaHistory,
  robot: FaRobot,
  tachometer: FaTachometerAlt,
  compass: FaCompass,
};

/**
 * Mobile-first accessible Navigation Drawer.
 * - Mounted ONLY when open on mobile viewports (no duplicate DOM trees)
 * - Locks background scroll & restores exact scrollY on close (`useScrollLock`)
 * - Restores focus back to the hamburger trigger button when closed
 * - Converts Platforms & Tools dropdowns into smooth CSS Grid Accordions
 * - Minimum 44x44px touch targets + iOS Safe Area insets
 */
export default function MobileNavigation({
  onClose,
  triggerRef,
  palette,
  setPalette,
  themeMode,
  setThemeMode,
  xrayEnabled,
  onToolAction,
}) {
  const { pathname } = useLocation();
  const { lang, setLang, preloadLang, languages, t } = useI18n();
  const drawerRef = useRef(null);

  const [platformsOpen, setPlatformsOpen] = useState(() =>
    pathname.startsWith("/download/")
  );
  const [toolsOpen, setToolsOpen] = useState(false);

  useScrollLock(true);
  useFocusTrap(drawerRef, true);

  useEffect(() => {
    const prevActive = document.activeElement;
    drawerRef.current?.focus?.({ preventScroll: true });

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const restoreTarget = triggerRef?.current || prevActive;
      try {
        restoreTarget?.focus?.({ preventScroll: true });
      } catch {
        restoreTarget?.focus?.();
      }
    };
  }, [onClose, triggerRef]);

  return (
    <>
      <div
        className="ts-drawer-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        ref={drawerRef}
        id="ts-mobile-drawer"
        className="ts-mobile-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={t("nav.mobileMenu")}
        tabIndex={-1}
      >
        <nav className="ts-mobile-nav" aria-label={t("nav.mobileNav")}>
          <NavLink
            end
            to="/"
            className="ts-mobile-link"
            onClick={onClose}
          >
            <FaHome size={14} className="ts-mobile-link-icon" aria-hidden="true" />
            <span>{t("nav.home")}</span>
          </NavLink>

          {/* Accordion 1: Platforms */}
          <div
            className={
              "ts-mobile-accordion" + (platformsOpen ? " is-open" : "")
            }
          >
            <button
              type="button"
              className={
                "ts-mobile-acc-trigger" +
                (pathname.startsWith("/download/") ? " is-current-group" : "")
              }
              aria-expanded={platformsOpen}
              aria-controls="ts-mobile-platforms-panel"
              onClick={() => setPlatformsOpen((prev) => !prev)}
            >
              <span>{t("nav.platforms")}</span>
              <FaChevronDown
                size={11}
                className="ts-mobile-acc-caret"
                aria-hidden="true"
              />
            </button>
            <div
              id="ts-mobile-platforms-panel"
              className="ts-mobile-acc-collapse"
              aria-hidden={!platformsOpen}
            >
              <div className="ts-mobile-acc-body">
                {PLATFORM_NAV_ITEMS.map((item) => {
                  const Icon = item.Icon;
                  return (
                    <NavLink
                      key={item.id}
                      to={item.route}
                      className="ts-mobile-sublink"
                      tabIndex={platformsOpen ? 0 : -1}
                      onClick={onClose}
                    >
                      <span
                        className={`ts-nav-dd-emblem ts-dl-badge-${item.id}`}
                        aria-hidden="true"
                      >
                        <Icon size={13} />
                      </span>
                      <span className="ts-mobile-sublink-text">
                        <strong>{item.name}</strong>
                        <span>{item.specTag}</span>
                      </span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Accordion 2: Tools */}
          <div
            className={"ts-mobile-accordion" + (toolsOpen ? " is-open" : "")}
          >
            <button
              type="button"
              className="ts-mobile-acc-trigger"
              aria-expanded={toolsOpen}
              aria-controls="ts-mobile-tools-panel"
              onClick={() => setToolsOpen((prev) => !prev)}
            >
              <span>{t("nav.tools")}</span>
              <FaChevronDown
                size={11}
                className="ts-mobile-acc-caret"
                aria-hidden="true"
              />
            </button>
            <div
              id="ts-mobile-tools-panel"
              className="ts-mobile-acc-collapse"
              aria-hidden={!toolsOpen}
            >
              <div className="ts-mobile-acc-body">
                {HEADER_TOOL_ITEMS.map((item) => {
                  const Icon = TOOL_ICONS[item.iconName] || FaCompass;
                  if (item.to) {
                    return (
                      <Link
                        key={item.id}
                        to={item.to}
                        className="ts-mobile-sublink"
                        tabIndex={toolsOpen ? 0 : -1}
                        onClick={onClose}
                      >
                        <span className="ts-nav-dd-tool-icon" aria-hidden="true">
                          <Icon size={13} />
                        </span>
                        <span className="ts-mobile-sublink-text">
                          <strong>{t(item.labelKey)}</strong>
                          <span>{t(item.descKey)}</span>
                        </span>
                      </Link>
                    );
                  }
                  const activeTool =
                    item.action === "open-performance" && xrayEnabled;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={
                        "ts-mobile-sublink" + (activeTool ? " is-active" : "")
                      }
                      tabIndex={toolsOpen ? 0 : -1}
                      onClick={() => {
                        onClose();
                        onToolAction(item.action);
                      }}
                    >
                      <span className="ts-nav-dd-tool-icon" aria-hidden="true">
                        <Icon size={13} />
                      </span>
                      <span className="ts-mobile-sublink-text">
                        <strong>{t(item.labelKey)}</strong>
                        <span>{t(item.descKey)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <NavLink to="/guide" className="ts-mobile-link" onClick={onClose}>
            <FaBookOpen
              size={14}
              className="ts-mobile-link-icon"
              aria-hidden="true"
            />
            <span>{t("nav.guide")}</span>
          </NavLink>
        </nav>

        {/* Quick AI Assistant CTA inside mobile drawer */}
        <button
          type="button"
          className="ts-btn ts-btn-accent ts-mobile-ai-cta"
          onClick={() => {
            onClose();
            onToolAction("open-ai");
          }}
        >
          <FaRobot size={14} aria-hidden="true" />
          <span>{t("nav.aiAssistant")}</span>
        </button>

        {/* Theme Mode */}
        <div className="ts-mobile-group">
          <span className="ts-mobile-group-label">{t("nav.themeHeading")}</span>
          <div className="ts-mobile-seg">
            {[
              { id: "light", label: t("nav.themeLight") },
              { id: "system", label: t("nav.themeSystem") },
              { id: "dark", label: t("nav.themeDark") },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={themeMode === opt.id ? "is-active" : ""}
                aria-pressed={themeMode === opt.id}
                onClick={() => setThemeMode(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Language Selector */}
        <div className="ts-mobile-group">
          <span className="ts-mobile-group-label">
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
                onFocus={() => preloadLang(item.code)}
                onClick={() => setLang(item.code)}
              >
                {item.short}
              </button>
            ))}
          </div>
        </div>

        {/* Accent Palette */}
        <div className="ts-mobile-group ts-mobile-palettes">
          <span className="ts-mobile-group-label">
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
                  aria-label={t("nav.selectPalette", { name })}
                  aria-pressed={item.id === palette}
                  onClick={() => setPalette(item.id)}
                >
                  <span
                    className="ts-mobile-swatch-dot"
                    style={{ background: item.swatch }}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
