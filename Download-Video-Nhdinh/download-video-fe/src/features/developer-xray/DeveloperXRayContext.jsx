import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { onPlatformEvent } from "../../shared/services/platformBus";

const DeveloperXRayContext = createContext(null);

export function DeveloperXRayProvider({ children }) {
  const [enabled, setEnabled] = useState(false);
  const openerRef = useRef(null);

  const openXRay = useCallback((_options = {}, triggerEl = null) => {
    openerRef.current =
      triggerEl ||
      (typeof document !== "undefined" ? document.activeElement : null);
    setEnabled(true);
  }, []);

  const closeXRay = useCallback((restoreFocus = true) => {
    setEnabled(false);
    if (restoreFocus) {
      const target = openerRef.current;
      if (target && typeof target.focus === "function" && target.isConnected) {
        requestAnimationFrame(() => {
          if (target.isConnected) target.focus();
        });
      }
    }
  }, []);

  const toggleXRay = useCallback(
    (triggerEl = null) => {
      if (enabled) {
        closeXRay(true);
      } else {
        openXRay({}, triggerEl);
      }
    },
    [enabled, openXRay, closeXRay]
  );

  // Desktop non-conflicting shortcut: Alt + Shift + X
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.altKey && e.shiftKey && (e.key === "X" || e.key === "x")) {
        e.preventDefault();
        toggleXRay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleXRay]);

  // Listen to synchronized cross-module commands (e.g. from AI Assistant)
  useEffect(() => {
    const u1 = onPlatformEvent("xray:open", () => openXRay());
    const u2 = onPlatformEvent("xray:close", () => closeXRay(false));
    const u3 = onPlatformEvent("xray:toggle", () =>
      setEnabled((prev) => !prev)
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [openXRay, closeXRay]);

  const value = useMemo(
    () => ({
      enabled,
      openXRay,
      closeXRay,
      toggleXRay,
    }),
    [enabled, openXRay, closeXRay, toggleXRay]
  );

  return (
    <DeveloperXRayContext.Provider value={value}>
      {children}
    </DeveloperXRayContext.Provider>
  );
}

export function useDeveloperXRay() {
  const ctx = useContext(DeveloperXRayContext);
  if (!ctx) {
    return {
      enabled: false,
      openXRay: () => {},
      closeXRay: () => {},
      toggleXRay: () => {},
    };
  }
  return ctx;
}
