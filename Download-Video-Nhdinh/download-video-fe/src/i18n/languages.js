export const DEFAULT_LANG = "vi";

export const LANGUAGES = [
  { code: "vi", short: "VI", nativeName: "Tiếng Việt", region: "Việt Nam" },
  { code: "en", short: "EN", nativeName: "English", region: "Global" },
  { code: "zh", short: "ZH", nativeName: "简体中文", region: "中文" },
  { code: "ja", short: "JA", nativeName: "日本語", region: "日本" },
  { code: "ko", short: "KO", nativeName: "한국어", region: "대한민국" },
  { code: "th", short: "TH", nativeName: "ไทย", region: "ประเทศไทย" },
  {
    code: "id",
    short: "ID",
    nativeName: "Bahasa Indonesia",
    region: "Indonesia",
  },
  { code: "es", short: "ES", nativeName: "Español", region: "Internacional" },
];

export const VALID_LANG_CODES = new Set(LANGUAGES.map((l) => l.code));
