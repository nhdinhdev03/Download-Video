import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const THEME_STORAGE_KEY = "theme:mode:v2";
const PERF_STORAGE_KEY = "nhdinh:perf:v1";
const FONT_STORAGE_KEY = "nhdinh:font:v1";

export const THEME_MODES = ["light", "dark", "system"];
export const PERF_MODES = ["auto", "high", "balanced", "lite"];

const PlatformSettingsContext = createContext(null);

function readStorage(key, validList, fallback) {
  try {
    const val = window.localStorage.getItem(key);
    if (val && validList.includes(val)) return val;
  } catch {
    /* Storage may be unavailable. */
  }
  return fallback;
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* Optional persistence. */
  }
}

function detectSystemDark() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function detectAutoPerfTier() {
  if (typeof window === "undefined") return "high";
  const reducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) return "lite";

  const nav = typeof navigator !== "undefined" ? navigator : {};
  const mem = typeof nav.deviceMemory === "number" ? nav.deviceMemory : null;
  const cores =
    typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : null;
  const saveData = Boolean(nav.connection?.saveData);

  if (saveData || (mem !== null && mem <= 2) || (cores !== null && cores <= 2)) {
    return "lite";
  }
  if (window.innerWidth <= 768 || (mem !== null && mem <= 4) || (cores !== null && cores <= 4)) {
    return "balanced";
  }
  return "high";
}

export function PlatformSettingsProvider({ children }) {
  const [themeMode, setThemeModeState] = useState(() =>
    readStorage(THEME_STORAGE_KEY, THEME_MODES, "light")
  );
  const [systemDark, setSystemDark] = useState(detectSystemDark);
  const [perfPreference, setPerfPreferenceState] = useState(() =>
    readStorage(PERF_STORAGE_KEY, PERF_MODES, "auto")
  );
  const [autoDetectedTier, setAutoDetectedTier] = useState(detectAutoPerfTier);
  const [fontScale, setFontScaleState] = useState(() =>
    readStorage(FONT_STORAGE_KEY, ["normal", "large"], "normal")
  );

  // Watch OS color-scheme changes cleanly (only affects rendered theme when themeMode === "system")
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e) => setSystemDark(Boolean(e.matches));
    setSystemDark(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  // Watch prefers-reduced-motion & one-shot frame pacing check (zero continuous loops, zero flickering)
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => {
      setAutoDetectedTier(detectAutoPerfTier());
    };
    mq.addEventListener?.("change", onMotionChange);

    // One-shot short 600ms rAF cadence sample only when auto mode starts at "high"
    let rafId = null;
    let cancelled = false;
    if (perfPreference === "auto" && detectAutoPerfTier() === "high" && typeof requestAnimationFrame === "function") {
      const start = performance.now();
      let frames = 0;
      const sample = (now) => {
        if (cancelled || document.hidden) return;
        frames += 1;
        if (now - start >= 600) {
          const fps = (frames * 1000) / Math.max(1, now - start);
          if (fps < 28) {
            setAutoDetectedTier("lite");
          } else if (fps < 45) {
            setAutoDetectedTier("balanced");
          }
          return;
        }
        rafId = requestAnimationFrame(sample);
      };
      rafId = requestAnimationFrame(sample);
    }

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      mq.removeEventListener?.("change", onMotionChange);
    };
  }, [perfPreference]);

  const dark = themeMode === "system" ? systemDark : themeMode === "dark";
  const effectivePerf =
    perfPreference === "auto" ? autoDetectedTier : perfPreference;

  const setThemeMode = useCallback((next) => {
    if (!THEME_MODES.includes(next)) return;
    setThemeModeState(next);
    writeStorage(THEME_STORAGE_KEY, next);
  }, []);

  const toggleDark = useCallback(() => {
    setThemeMode(dark ? "light" : "dark");
  }, [dark, setThemeMode]);

  const setPerfPreference = useCallback((next) => {
    if (!PERF_MODES.includes(next)) return;
    setPerfPreferenceState(next);
    writeStorage(PERF_STORAGE_KEY, next);
  }, []);

  const setFontScale = useCallback((next) => {
    const clean = next === "large" ? "large" : "normal";
    setFontScaleState(clean);
    writeStorage(FONT_STORAGE_KEY, clean);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("dark-mode", dark);
    document.documentElement.dataset.themeMode = themeMode;
    document.documentElement.dataset.perf = effectivePerf;
    document.documentElement.dataset.fontScale = fontScale;
  }, [dark, themeMode, effectivePerf, fontScale]);

  const value = useMemo(
    () => ({
      themeMode,
      dark,
      setThemeMode,
      toggleDark,
      perfPreference,
      effectivePerf,
      setPerfPreference,
      fontScale,
      setFontScale,
    }),
    [
      themeMode,
      dark,
      setThemeMode,
      toggleDark,
      perfPreference,
      effectivePerf,
      setPerfPreference,
      fontScale,
      setFontScale,
    ]
  );

  return (
    <PlatformSettingsContext.Provider value={value}>
      {children}
    </PlatformSettingsContext.Provider>
  );
}

export function usePlatformSettings() {
  const ctx = useContext(PlatformSettingsContext);
  if (!ctx) {
    return {
      themeMode: "light",
      dark: false,
      setThemeMode: () => {},
      toggleDark: () => {},
      perfPreference: "auto",
      effectivePerf: "high",
      setPerfPreference: () => {},
      fontScale: "normal",
      setFontScale: () => {},
    };
  }
  return ctx;
}
