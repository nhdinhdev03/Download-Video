import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  AiAssistantProvider,
  useAiAssistant,
} from "../components/AiAssistant/AiAssistantContext";
import CopyrightNoticeModal, {
  UsageNoticeContext,
  isCopyrightAcknowledged,
  persistCopyrightAcknowledged,
} from "../components/CopyrightNotice/CopyrightNoticeModal";
import FloatingSupportDock from "../components/FloatingSupportDock/FloatingSupportDock";
import Footer from "../components/Footer/Footer";
import Header from "../components/Header/Header";
import {
  detectRoutePlatform,
  PALETTES,
  VALID_PALETTE_IDS,
} from "../config/navigation";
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
};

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
      const saved = localStorage.getItem("uupm:palette");
      if (saved && VALID_PALETTE_IDS.has(saved)) return saved;
    } catch {
      /* Storage can be disabled. */
    }
    return "cobalt";
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState(() => {
    if (isCopyrightAcknowledged()) return null;
    return location.pathname === "/" ? "inline" : "modal";
  });

  const activePalette =
    PALETTES.find((p) => p.id === palette) || PALETTES[0];

  const handleCloseCopyright = useCallback(() => {
    persistCopyrightAcknowledged();
    setNotice(null);
  }, []);

  const handleOpenCopyright = useCallback(() => {
    setNotice("modal");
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
      localStorage.setItem("uupm:palette", palette);
    } catch {
      /* Optional preference. */
    }
  }, [palette, activePalette, dark]);

  // Lazy route content may arrive after navigation. Wait only for that commit.
  useEffect(() => {
    if (!location.hash) {
      window.scrollTo?.({ top: 0, behavior: "instant" });
      return;
    }
    const targetId = location.hash.slice(1);
    const scrollToTarget = () => {
      const target = document.getElementById(targetId);
      if (!target) return false;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
        document.documentElement.dataset.perf === "lite";
      target.scrollIntoView?.({ behavior: reduced ? "instant" : "smooth", block: "start" });
      return true;
    };

    const main = document.getElementById("vd-content");
    if (scrollToTarget() || !main?.querySelector(".ts-route-fallback")) return;
    const observer = new MutationObserver(() => {
      if (scrollToTarget() || !main.querySelector(".ts-route-fallback")) observer.disconnect();
    });
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [location.pathname, location.hash, location.key]);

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
          <UsageNoticeContext.Provider
            value={notice === "inline" ? {
              onClose: handleCloseCopyright,
              onDetails: handleOpenCopyright,
            } : null}
          >
            {children}
          </UsageNoticeContext.Provider>
        </div>
      </main>

      {!menuOpen && <FloatingSupportDock />}

      <Footer
        onOpenAi={handleOpenAi}
        onTogglePerformance={toggleXRay}
        onOpenCopyright={handleOpenCopyright}
      />

      <CopyrightNoticeModal
        open={notice === "modal"}
        onClose={handleCloseCopyright}
      />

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
