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
  const loadSeqRef = useRef(0);

  const setLang = useCallback((next) => {
    if (!VALID_LANG_CODES.has(next)) return;
    setLangState(next);
    if (DICT_CACHE[next]) {
      setDict(DICT_CACHE[next]);
    }
  }, []);

  useEffect(() => {
    if (DICT_CACHE[lang]) {
      setDict(DICT_CACHE[lang]);
      return undefined;
    }
    const loader = LANG_LOADERS[lang];
    if (!loader) {
      setDict(vi);
      return undefined;
    }

    const seq = ++loadSeqRef.current;
    let active = true;

    loader()
      .then((mod) => {
        const loaded = mod?.default || vi;
        DICT_CACHE[lang] = loaded;
        if (active && loadSeqRef.current === seq) {
          setDict(loaded);
        }
      })
      .catch(() => {
        if (active && loadSeqRef.current === seq) {
          setDict(vi);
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
      const raw = getNestedValue(dict, path) ?? getNestedValue(vi, path);
      if (typeof raw === "string") {
        return interpolate(raw, vars);
      }
      return raw ?? path;
    },
    [dict]
  );

  const value = useMemo(
    () => ({
      lang,
      setLang,
      language,
      languages: LANGUAGES,
      dict,
      t,
    }),
    [lang, setLang, language, dict, t]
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
