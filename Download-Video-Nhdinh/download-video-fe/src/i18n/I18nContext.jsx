import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { DEFAULT_LANG, LANGUAGES, VALID_LANG_CODES } from "./languages";
import vi from "./translations/vi";

const STORAGE_KEY = "app:lang";

const LANG_LOADERS = {
  en: () => import("./translations/en"),
  zh: () => import("./translations/zh"),
  ja: () => import("./translations/ja"),
  ko: () => import("./translations/ko"),
  th: () => import("./translations/th"),
  id: () => import("./translations/id"),
  es: () => import("./translations/es"),
};

const DICT_CACHE = { vi };
const INFLIGHT_LOADS = new Map();

function loadLanguageBundle(code) {
  if (DICT_CACHE[code]) return Promise.resolve(DICT_CACHE[code]);
  const loader = LANG_LOADERS[code];
  if (!loader) return Promise.resolve(vi);
  if (INFLIGHT_LOADS.has(code)) return INFLIGHT_LOADS.get(code);

  const req = loader()
    .then((mod) => {
      const loaded = mod?.default || vi;
      DICT_CACHE[code] = loaded;
      INFLIGHT_LOADS.delete(code);
      return loaded;
    })
    .catch(() => {
      INFLIGHT_LOADS.delete(code);
      return DICT_CACHE.en || vi;
    });

  INFLIGHT_LOADS.set(code, req);
  return req;
}

function getNestedValue(obj, path) {
  if (!obj || !path) return undefined;
  return path.split(".").reduce((acc, key) => {
    if (acc && typeof acc === "object" && key in acc) {
      return acc[key];
    }
    return undefined;
  }, obj);
}

function interpolate(template, vars) {
  if (typeof template !== "string" || !vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined && vars[key] !== null
      ? String(vars[key])
      : `{${key}}`
  );
}

function resolveInitialLang() {
  if (typeof window !== "undefined") {
    try {
      const param = new URLSearchParams(window.location.search).get("lang");
      if (param && VALID_LANG_CODES.has(param)) {
        return param;
      }
    } catch {
      /* Ignore URL parsing errors. */
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && VALID_LANG_CODES.has(saved)) {
        return saved;
      }
    } catch {
      /* Storage may be unavailable. */
    }
  }
  return DEFAULT_LANG;
}

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(resolveInitialLang);
  const [dict, setDict] = useState(() => DICT_CACHE[resolveInitialLang()] || vi);
  const [isLoadingLang, setIsLoadingLang] = useState(
    () => !DICT_CACHE[resolveInitialLang()]
  );
  const loadSeqRef = useRef(0);

  const preloadLang = useCallback((code) => {
    if (!VALID_LANG_CODES.has(code) || DICT_CACHE[code]) return;
    loadLanguageBundle(code);
  }, []);

  const setLang = useCallback((next) => {
    if (!VALID_LANG_CODES.has(next)) return;
    setLangState(next);
    if (DICT_CACHE[next]) {
      setDict(DICT_CACHE[next]);
      setIsLoadingLang(false);
    } else {
      setIsLoadingLang(true);
    }
  }, []);

  useEffect(() => {
    if (DICT_CACHE[lang]) {
      setDict(DICT_CACHE[lang]);
      setIsLoadingLang(false);
      return undefined;
    }

    const seq = ++loadSeqRef.current;
    let active = true;
    setIsLoadingLang(true);

    loadLanguageBundle(lang).then((loaded) => {
      if (active && loadSeqRef.current === seq) {
        setDict(loaded);
        setIsLoadingLang(false);
      }
    });

    return () => {
      active = false;
    };
  }, [lang]);

  const language =
    LANGUAGES.find((item) => item.code === lang) || LANGUAGES[0];

  useEffect(() => {
    document.documentElement.lang = lang;
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta && dict?.meta?.description) {
      descMeta.setAttribute("content", dict.meta.description);
    }
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* Optional preference. */
    }
  }, [lang, dict]);

  const t = useCallback(
    (path, vars) => {
      const raw =
        getNestedValue(dict, path) ??
        (lang !== "vi" ? getNestedValue(DICT_CACHE.en, path) : undefined) ??
        getNestedValue(vi, path);
      if (typeof raw === "string") {
        return interpolate(raw, vars);
      }
      return raw ?? path;
    },
    [dict, lang]
  );

  const value = useMemo(
    () => ({
      lang,
      locale: language.locale || "vi-VN",
      isLoadingLang,
      setLang,
      preloadLang,
      language,
      languages: LANGUAGES,
      dict,
      t,
    }),
    [lang, language, isLoadingLang, setLang, preloadLang, dict, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return ctx;
}
