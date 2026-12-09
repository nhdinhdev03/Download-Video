import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  AiAssistantProvider,
  useAiAssistant,
} from "../components/AiAssistant/AiAssistantContext";
import CopyrightNoticeModal, {
  isCopyrightAcknowledged,
  persistCopyrightAcknowledged,
} from "../components/CopyrightNotice/CopyrightNoticeModal";
import FloatingSupportDock from "../components/FloatingSupportDock/FloatingSupportDock";
import Footer from "../components/Footer/Footer";
import Header from "../components/Header/Header";
import { PALETTES, VALID_PALETTE_IDS } from "../config/navigation";
import { PLATFORM_NAV_MAP } from "../config/navigation";
import {
  DeveloperXRayProvider,
  useDeveloperXRay,
} from "../features/developer-xray/DeveloperXRayContext";
import {
  GuidedTourProvider,
  useGuidedTour,
} from "../features/guided-tour/GuidedTourContext";
import { installMetricsObserver } from "../features/performance/metricsStore";
import {
  PlatformSettingsProvider,
  usePlatformSettings,
} from "../features/performance/PlatformSettingsContext";
import { useI18n } from "../i18n/I18nContext";
import ToastHost from "../shared/components/ToastHost";
import { trackPageView } from "../utils/analytics";
import "./MainLayout.scss";

export { PALETTES };

// Heavy interactive overlays are lazy-loaded strictly on demand (zero initial homepage bundle tax)
const AiAssistantDrawer = lazy(() =>
  import("../components/AiAssistant/AiAssistantDrawer")
);
const DeveloperXRayOverlay = lazy(() =>
  import("../features/developer-xray/DeveloperXRayOverlay")
);
const GuidedTourOverlay = lazy(() =>
  import("../features/guided-tour/GuidedTourOverlay")
);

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

function detectRoutePlatform(pathname) {
  const match = /^\/download\/([a-z0-9_-]+)/i.exec(pathname || "");
  if (!match) return null;
  return PLATFORM_NAV_MAP[match[1].toLowerCase()] || null;
}

function MainLayoutInner({ children }) {
  const location = useLocation();
  const { lang, t } = useI18n();
  const {
    dark,
    themeMode,
    setThemeMode,
    toggleDark,
    perfPreference,
    effectivePerf,
    setPerfPreference,
  } = usePlatformSettings();
  const { enabled: xrayEnabled, toggleXRay } = useDeveloperXRay();
  const { open: aiOpen, openAssistant } = useAiAssistant();
  const { active: tourActive, startTour } = useGuidedTour();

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
  const [copyrightOpen, setCopyrightOpen] = useState(
    () => !isCopyrightAcknowledged()
  );

  const activePalette =
    PALETTES.find((p) => p.id === palette) || PALETTES[0];

  const handleCloseCopyright = useCallback(() => {
    persistCopyrightAcknowledged();
    setCopyrightOpen(false);
  }, []);

  const handleOpenCopyright = useCallback(() => {
    setCopyrightOpen(true);
  }, []);

  const handleOpenAi = useCallback(
    (triggerEl) => {
      const routePlatform = detectRoutePlatform(location.pathname);
      openAssistant(
        {
          mode: "help",
          platform: routePlatform?.id || null,
          platformName: routePlatform?.name || null,
        },
        triggerEl
      );
    },
    [location.pathname, openAssistant]
  );

  useEffect(() => {
    installMetricsObserver();
  }, []);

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

  // Smooth hash navigation or scroll-to-top on route change
  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.slice(1);
      const timer = setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          const reduced =
            window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
            document.documentElement.dataset.perf === "lite";
          el.scrollIntoView?.({
            behavior: reduced ? "auto" : "smooth",
            block: "start",
          });
        }
      }, 60);
      return () => clearTimeout(timer);
    }
    window.scrollTo?.({ top: 0, behavior: "auto" });
    return undefined;
  }, [location.pathname, location.hash]);

  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    const titleKey =
      ROUTE_TITLE_KEYS[location.pathname] || "meta.routeTitles.notFound";
    document.title = t(titleKey);
  }, [location.pathname, lang, t]);

  return (
    <div
      className={"ts-shell" + (dark ? " dark-mode" : "")}
      data-palette={palette}
    >
      <a className="ts-skip" href="#vd-content">
        {t("nav.skipToContent")}
      </a>

      <Header
        palette={palette}
        setPalette={setPalette}
        dark={dark}
        themeMode={themeMode}
        setThemeMode={setThemeMode}
        toggleDark={toggleDark}
        perfPreference={perfPreference}
        effectivePerf={effectivePerf}
        setPerfPreference={setPerfPreference}
        xrayEnabled={xrayEnabled}
        onTogglePerformance={toggleXRay}
        onOpenAi={handleOpenAi}
        onStartTour={startTour}
        menuOpen={menuOpen}
        setMenuOpen={setMenuOpen}
      />

      <main id="vd-content" tabIndex={-1} className="ts-main">
        <div key={location.pathname} className="ts-route-stage">
          {children}
        </div>
      </main>

      <Footer
        onOpenAi={handleOpenAi}
        onTogglePerformance={toggleXRay}
        onOpenCopyright={handleOpenCopyright}
      />

      <CopyrightNoticeModal
        open={copyrightOpen && !location.pathname.startsWith("/admin")}
        onClose={handleCloseCopyright}
      />

      {!menuOpen && <FloatingSupportDock />}
      <ToastHost />

      <Suspense fallback={null}>
        {aiOpen && <AiAssistantDrawer />}
        {xrayEnabled && <DeveloperXRayOverlay />}
        {tourActive && <GuidedTourOverlay />}
      </Suspense>
    </div>
  );
}

export default function MainLayout({ children }) {
  return (
    <PlatformSettingsProvider>
      <DeveloperXRayProvider>
        <GuidedTourProvider>
          <AiAssistantProvider>
            <MainLayoutInner>{children}</MainLayoutInner>
          </AiAssistantProvider>
        </GuidedTourProvider>
      </DeveloperXRayProvider>
    </PlatformSettingsProvider>
  );
}
