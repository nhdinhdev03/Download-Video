import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  FaCheck,
  FaDownload,
  FaRobot,
  FaTachometerAlt,
} from "react-icons/fa";
import { Link, useLocation } from "react-router-dom";
import { PALETTES } from "../../config/navigation";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useScrollDirection } from "../../hooks/useScrollDirection";
import { useI18n } from "../../i18n/I18nContext";
import LanguageSelector from "../Shared/LanguageSelector";
import ThemeToggle from "../Shared/ThemeToggle";
import DesktopNavigation from "./DesktopNavigation";
import "./Header.scss";

// Mobile drawer is code-split and loaded only when the user actually taps the mobile menu
const MobileNavigation = lazy(() => import("./MobileNavigation"));

/**
 * Production-Ready Premium SaaS Header:
 * - Smart sticky transparent-to-glass transition + compact scroll shrink
 * - Zero-rerender rAF scroll-progress bar
 * - Conditional Desktop vs Mobile navigation mount (zero duplicate nav trees)
 * - Accessible dropdowns, Palette/Theme/Performance popover, Language switcher & AI shortcut
 */
export default function Header({
  palette,
  setPalette,
  dark,
  themeMode,
  setThemeMode,
  toggleDark,
  perfPreference,
  effectivePerf,
  setPerfPreference,
  xrayEnabled,
  onTogglePerformance,
  onOpenAi,
  onStartTour,
  menuOpen,
  setMenuOpen,
}) {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const isMobile = useMediaQuery("(max-width: 960px)", false);

  const progressBarRef = useRef(null);
  const paletteRef = useRef(null);
  const paletteBtnRef = useRef(null);
  const menuBtnRef = useRef(null);

  const { scrolled, compact } = useScrollDirection(progressBarRef);
  const [openMenu, setOpenMenu] = useState(null); // null | "platforms" | "tools" | "lang" | "palette"

  const activePalette =
    PALETTES.find((p) => p.id === palette) || PALETTES[0];
  const activePaletteName = t(`palettes.${activePalette.id}`);

  // Auto-close all popovers/drawers when route changes
  useEffect(() => {
    setOpenMenu(null);
    setMenuOpen(false);
  }, [pathname, setMenuOpen]);

  // Auto-close mobile drawer when crossing into desktop breakpoint
  useEffect(() => {
    if (!isMobile && menuOpen) {
      setMenuOpen(false);
    }
  }, [isMobile, menuOpen, setMenuOpen]);

  // Outside click & Escape for palette popover
  const paletteOpen = openMenu === "palette";
  useEffect(() => {
    if (!paletteOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpenMenu(null);
        paletteBtnRef.current?.focus?.();
      }
    };
    const onPointerDown = (e) => {
      if (paletteRef.current && !paletteRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [paletteOpen]);

  const handleToolAction = useCallback(
    (action, triggerEl) => {
      if (action === "open-ai") {
        onOpenAi?.(triggerEl);
      } else if (action === "open-performance") {
        onTogglePerformance?.(triggerEl);
      } else if (action === "start-tour") {
        onStartTour?.();
      }
    },
    [onOpenAi, onTogglePerformance, onStartTour]
  );

  const handleCloseMobile = useCallback(() => {
    setMenuOpen(false);
  }, [setMenuOpen]);

  return (
    <header
      data-xray="app-header"
      className={
        "ts-header" +
        (scrolled ? " is-scrolled" : " is-top") +
        (compact && !menuOpen ? " is-compact" : "") +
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

        {!isMobile && (
          <DesktopNavigation
            openMenu={openMenu}
            setOpenMenu={setOpenMenu}
            onToolAction={handleToolAction}
          />
        )}

        <div className="ts-nav-right">
          {!isMobile && (
            <LanguageSelector
              variant="header"
              open={openMenu === "lang"}
              onOpenChange={(next) => setOpenMenu(next ? "lang" : null)}
            />
          )}

          {/* Accent Palette, Theme Mode & Adaptive Performance Popover */}
          {!isMobile && (
            <div className="ts-palette-anchor" ref={paletteRef}>
              <button
                ref={paletteBtnRef}
                type="button"
                className={
                  "ts-icon-btn ts-palette-btn" +
                  (paletteOpen ? " is-active-soft" : "")
                }
                onClick={() =>
                  setOpenMenu((prev) => (prev === "palette" ? null : "palette"))
                }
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
                          setOpenMenu(null);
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

                  <div className="ts-popover-sep" />
                  <p className="ts-palette-heading">{t("nav.themeHeading")}</p>
                  <div className="ts-popover-seg">
                    {[
                      { id: "light", label: t("nav.themeLight") },
                      { id: "system", label: t("nav.themeSystem") },
                      { id: "dark", label: t("nav.themeDark") },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={themeMode === opt.id ? "is-active" : ""}
                        onClick={() => setThemeMode(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <p className="ts-palette-heading" style={{ marginTop: 8 }}>
                    {t("nav.effectsHeading", {
                      mode: effectivePerf.toUpperCase(),
                    })}
                  </p>
                  <div className="ts-popover-seg">
                    {["auto", "high", "balanced", "lite"].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={perfPreference === mode ? "is-active" : ""}
                        onClick={() => setPerfPreference(mode)}
                      >
                        {mode.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Performance Optimization Panel Toggle */}
          <button
            type="button"
            className={
              "ts-icon-btn ts-xray-nav-btn" + (xrayEnabled ? " is-active" : "")
            }
            onClick={(e) => onTogglePerformance?.(e.currentTarget)}
            aria-label={t("xray.tabPerformance")}
            aria-pressed={xrayEnabled}
            title={`${t("xray.tabPerformance")} (Alt+Shift+X)`}
          >
            <FaTachometerAlt size={14} aria-hidden="true" />
          </button>

          <ThemeToggle dark={dark} onToggle={toggleDark} />

          {/* Desktop AI Assistant Quick Button (distinct label from Floating Dock) */}
          {!isMobile && (
            <button
              type="button"
              className="ts-header-ai-btn"
              onClick={(e) => onOpenAi?.(e.currentTarget)}
              aria-label={t("nav.aiAssistant")}
              title={t("nav.aiAssistant")}
            >
              <FaRobot size={13} aria-hidden="true" />
              <span>AI</span>
            </button>
          )}

          {/* Animated Hamburger-to-X Trigger (Mobile only) */}
          {isMobile && (
            <button
              ref={menuBtnRef}
              type="button"
              className={"ts-menu-btn" + (menuOpen ? " is-open" : "")}
              aria-label={menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
              aria-expanded={menuOpen}
              aria-controls="ts-mobile-drawer"
              onClick={() => {
                setOpenMenu(null);
                setMenuOpen((prev) => !prev);
              }}
            >
              <span className="ts-hamburger" aria-hidden="true">
                <span className="ts-hamburger-line" />
                <span className="ts-hamburger-line" />
                <span className="ts-hamburger-line" />
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Subtle GPU-accelerated Reading/Scroll Progress Hairline */}
      <div
        ref={progressBarRef}
        className="ts-header-progress"
        aria-hidden="true"
      />

      {isMobile && menuOpen && (
        <Suspense fallback={null}>
          <MobileNavigation
            onClose={handleCloseMobile}
            triggerRef={menuBtnRef}
            palette={palette}
            setPalette={setPalette}
            themeMode={themeMode}
            setThemeMode={setThemeMode}
            xrayEnabled={xrayEnabled}
            onToolAction={handleToolAction}
          />
        </Suspense>
      )}
    </header>
  );
}
