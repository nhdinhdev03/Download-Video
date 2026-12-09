export const DEFAULT_LANG = "vi";

export const LANGUAGES = [
  {
    code: "vi",
    locale: "vi-VN",
    short: "VI",
    nativeName: "Tiếng Việt",
    region: "Việt Nam",
  },
  {
    code: "en",
    locale: "en-US",
    short: "EN",
    nativeName: "English",
    region: "Global",
  },
  {
    code: "zh",
    locale: "zh-CN",
    short: "ZH",
    nativeName: "简体中文",
    region: "中文",
  },
  {
    code: "ja",
    locale: "ja-JP",
    short: "JA",
    nativeName: "日本語",
    region: "日本",
  },
  {
    code: "ko",
    locale: "ko-KR",
    short: "KO",
    nativeName: "한국어",
    region: "대한민국",
  },
  {
    code: "th",
    locale: "th-TH",
    short: "TH",
    nativeName: "ไทย",
    region: "ประเทศไทย",
  },
  {
    code: "id",
    locale: "id-ID",
    short: "ID",
    nativeName: "Bahasa Indonesia",
    region: "Indonesia",
  },
  {
    code: "es",
    locale: "es-ES",
    short: "ES",
    nativeName: "Español",
    region: "Internacional",
  },
];

export const VALID_LANG_CODES = new Set(LANGUAGES.map((l) => l.code));
