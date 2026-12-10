import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";

const AiAssistantContext = createContext(null);

const MAX_CACHED_SESSIONS = 8;
const SESSION_STORAGE_KEY = "nhdinh:ai:sessions:v1";

function loadPersistedSessions() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function AiAssistantProvider({ children }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [activeContext, setActiveContext] = useState({
    mode: "help",
    sessionKey: "help:general",
    platform: null,
    platformName: null,
    stage: null,
    errorCode: null,
    quality: null,
    canRetry: false,
    errorSummary: "",
    onRetry: null,
    onClearUrl: null,
  });

  // Per-session conversation store prevents Task A and Task B from sharing/mixing context
  const [sessions, setSessions] = useState(loadPersistedSessions);
  const triggerElRef = useRef(null);
  const prevPathRef = useRef(pathname);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessions));
    } catch {
      /* sessionStorage may be blocked */
    }
  }, [sessions]);

  // If user navigates to another route while an error-scoped drawer is open, detach stale callbacks
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      setOpen(false);
      setActiveContext((prev) => ({
        ...prev,
        onRetry: null,
        onClearUrl: null,
      }));
    }
  }, [pathname]);

  const openAssistant = useCallback((options = {}, triggerEl = null) => {
    const opener =
      triggerEl ||
      (typeof document !== "undefined" ? document.activeElement : null);
    triggerElRef.current = opener;

    const mode = options.mode === "error" ? "error" : "help";
    const platform = options.platform || null;
    const stage = options.stage || null;
    const errorCode = options.errorCode || null;
    const errorId = options.errorId || "";
    const sessionKey =
      mode === "error"
        ? `error:${platform || "any"}:${stage || "any"}:${errorCode || "GENERIC"}:${errorId}`
        : `help:${platform || "general"}`;

    setActiveContext({
      mode,
      sessionKey,
      platform,
      platformName: options.platformName || null,
      stage,
      errorCode,
      quality: options.quality || null,
      canRetry: Boolean(options.canRetry),
      errorSummary: options.errorSummary || "",
      onRetry: typeof options.onRetry === "function" ? options.onRetry : null,
      onClearUrl:
        typeof options.onClearUrl === "function" ? options.onClearUrl : null,
    });
    setOpen(true);
  }, []);

  const closeAssistant = useCallback(({ restoreFocus = true } = {}) => {
    setOpen(false);
    if (restoreFocus) {
      const target = triggerElRef.current;
      if (target && typeof target.focus === "function" && target.isConnected) {
        requestAnimationFrame(() => {
          if (target.isConnected) {
            target.focus();
          }
        });
      }
    }
  }, []);

  const updateSession = useCallback((sessionKey, updater) => {
    setSessions((prev) => {
      const current = prev[sessionKey] || {
        messages: [],
        suggestions: null,
        autoAsked: false,
      };
      const next =
        typeof updater === "function" ? updater(current) : { ...current, ...updater };
      const merged = { ...prev, [sessionKey]: next };
      const keys = Object.keys(merged);
      if (keys.length > MAX_CACHED_SESSIONS) {
        const dropKey = keys.find((k) => k !== sessionKey);
        if (dropKey) {
          delete merged[dropKey];
        }
      }
      return merged;
    });
  }, []);

  const clearSession = useCallback((sessionKey) => {
    setSessions((prev) => ({
      ...prev,
      [sessionKey]: {
        messages: [],
        suggestions: null,
        autoAsked: true,
      },
    }));
  }, []);

  const activeSession = sessions[activeContext.sessionKey] || {
    messages: [],
    suggestions: null,
    autoAsked: false,
  };

  const value = useMemo(
    () => ({
      open,
      activeContext,
      activeSession,
      openAssistant,
      closeAssistant,
      updateSession,
      clearSession,
    }),
    [
      open,
      activeContext,
      activeSession,
      openAssistant,
      closeAssistant,
      updateSession,
      clearSession,
    ]
  );

  return (
    <AiAssistantContext.Provider value={value}>
      {children}
    </AiAssistantContext.Provider>
  );
}

export function useAiAssistant() {
  const ctx = useContext(AiAssistantContext);
  if (!ctx) {
    return {
      open: false,
      activeContext: null,
      activeSession: { messages: [], suggestions: null, autoAsked: false },
      openAssistant: () => {},
      closeAssistant: () => {},
      updateSession: () => {},
      clearSession: () => {},
    };
  }
  return ctx;
}
