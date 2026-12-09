import { describe, expect, test } from "vitest";
import en from "./translations/en";
import es from "./translations/es";
import id from "./translations/id";
import ja from "./translations/ja";
import ko from "./translations/ko";
import th from "./translations/th";
import vi from "./translations/vi";
import zh from "./translations/zh";
import { DEFAULT_LANG, LANGUAGES } from "./languages";

const LOCALES = { vi, en, zh, ja, ko, th, id, es };

function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      flatten(v, key, out);
    } else {
      out[key] = v;
    }
  }
  return out;
}

function extractVars(value) {
  if (typeof value !== "string") return [];
  return [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

// Distinct Vietnamese-only characters (never valid in en/zh/ja/ko/th/id/es)
const VI_ONLY_REGEX = /[ăâđơưằắẳẵặầấẩẫậờớởỡợừứửữựỳỵỷỹểệễẻẽỉịĩỏọõủụũĂÂĐƠƯ]/;

describe("Multi-language (i18n) completeness, placeholder integrity, and hygiene", () => {
  const baseFlat = flatten(vi);
  const baseKeys = Object.keys(baseFlat);

  test("defaults to Vietnamese and defines valid BCP-47 locales for all 8 languages", () => {
    expect(DEFAULT_LANG).toBe("vi");
    expect(LANGUAGES).toHaveLength(8);
    for (const item of LANGUAGES) {
      expect(item.locale).toMatch(/^[a-z]{2}-[A-Z]{2}$/);
      expect(LOCALES[item.code]).toBeDefined();
    }
  });

  for (const code of Object.keys(LOCALES)) {
    if (code === "vi") continue;

    test(`${code.toUpperCase()} has 100% key parity, matching placeholders, YouTube metadata, and zero Vietnamese leaks`, () => {
      const flat = flatten(LOCALES[code]);
      const missing = baseKeys.filter((k) => !(k in flat));
      const extra = Object.keys(flat).filter((k) => !baseKeys.includes(k));

      expect(missing).toEqual([]);
      expect(extra).toEqual([]);
      expect(String(flat["meta.routeTitles.home"])).toContain("YouTube");

      const placeholderMismatches = [];
      const viLeaks = [];

      for (const key of baseKeys) {
        const baseVal = baseFlat[key];
        const targetVal = flat[key];
        expect(Array.isArray(targetVal)).toBe(Array.isArray(baseVal));

        if (typeof baseVal === "string") {
          const baseVars = extractVars(baseVal);
          const targetVars = extractVars(targetVal);
          if (JSON.stringify(baseVars) !== JSON.stringify(targetVars)) {
            placeholderMismatches.push({ key, baseVars, targetVars });
          }
          if (VI_ONLY_REGEX.test(targetVal)) {
            viLeaks.push({ key, targetVal });
          }
        }
      }

      expect(placeholderMismatches).toEqual([]);
      expect(viLeaks).toEqual([]);
    });
  }
});
