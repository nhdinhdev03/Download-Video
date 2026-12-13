import {
  FaCut,
  FaFacebook,
  FaInstagram,
  FaTiktok,
  FaYoutube,
} from "react-icons/fa";
import { version as PACKAGE_VERSION } from "../../package.json";
import { CONTACT_CONFIG } from "./contact";

export const APP_VERSION = `v${PACKAGE_VERSION || "0.1.0"}`;

export const AUTHOR_INFO = {
  name: "Nhdinh",
  handle: "@nhdinhdev03",
  repoUrl: (CONTACT_CONFIG.githubIssues || "").replace(/\/issues\/?$/, ""),
};

export const PALETTES = [
  {
    id: "cobalt",
    swatch: "linear-gradient(135deg, #4f46e5, #06b6d4)",
    themeColor: "#f5f7fc",
    darkThemeColor: "#060913",
  },
  {
    id: "emerald",
    swatch: "linear-gradient(135deg, #059669, #14b8a6)",
    themeColor: "#f5f7fc",
    darkThemeColor: "#060913",
  },
  {
    id: "vermilion",
    swatch: "linear-gradient(135deg, #f97316, #ec4899)",
    themeColor: "#f5f7fc",
    darkThemeColor: "#060913",
  },
  {
    id: "amber",
    swatch: "linear-gradient(135deg, #d97706, #f43f5e)",
    themeColor: "#f5f7fc",
    darkThemeColor: "#060913",
  },
  {
    id: "crimson",
    swatch: "linear-gradient(135deg, #e11d48, #8b5cf6)",
    themeColor: "#f5f7fc",
    darkThemeColor: "#060913",
  },
];

export const VALID_PALETTE_IDS = new Set(PALETTES.map((p) => p.id));

/**
 * Lean single source of truth for supported platforms shared by Header,
 * Mobile Navigation, Footer, and `config/platforms.js` (keeps heavy prose
 * in lazy route chunks rather than the initial shell bundle).
 */
export const PLATFORM_NAV_ITEMS = [
  {
    id: "tiktok",
    name: "TikTok",
    route: "/download/tiktok",
    Icon: FaTiktok,
    specTag: "4K · HD · MP4/MP3",
    accentHex: "#141311",
    footerLabelKey: "footer.tiktokLink",
  },
  {
    id: "facebook",
    name: "Facebook",
    route: "/download/facebook",
    Icon: FaFacebook,
    specTag: "HD · REELS · MP4",
    accentHex: "#1858d6",
    footerLabelKey: "footer.facebookLink",
  },
  {
    id: "instagram",
    name: "Instagram",
    route: "/download/instagram",
    Icon: FaInstagram,
    specTag: "REELS · 60FPS · MP3",
    accentHex: "#c8234b",
    footerLabelKey: "footer.instagramLink",
  },
  {
    id: "capcut",
    name: "CapCut",
    route: "/download/capcut",
    Icon: FaCut,
    specTag: "KHÔNG LOGO · HD · MP4",
    accentHex: "#0d8a5f",
    footerLabelKey: "footer.capcutLink",
  },
  {
    id: "youtube",
    name: "YouTube",
    route: "/download/youtube",
    Icon: FaYoutube,
    specTag: "8K / 4K · MP4 / MP3",
    accentHex: "#cc0000",
    footerLabelKey: "footer.youtubeLink",
  },
];

export const PLATFORM_NAV_MAP = Object.fromEntries(
  PLATFORM_NAV_ITEMS.map((item) => [item.id, item])
);

/** Resolves platform navigation metadata from `/download/<platform>` routes. */
export function detectRoutePlatform(pathname) {
  const match = /^\/download\/([a-z0-9_-]+)/i.exec(pathname || "");
  return match ? PLATFORM_NAV_MAP[match[1].toLowerCase()] || null : null;
}

/**
 * Real interactive tools & utilities exposed in Header "Tools" dropdown
 * and Mobile Navigation accordion. Zero fake or disabled links.
 */
export const HEADER_TOOL_ITEMS = [
  {
    id: "recent",
    to: "/#recent-downloads",
    labelKey: "nav.toolsRecent",
    descKey: "nav.toolsRecentDesc",
    iconName: "history",
  },
  {
    id: "ai",
    action: "open-ai",
    labelKey: "nav.toolsAi",
    descKey: "nav.toolsAiDesc",
    iconName: "robot",
  },
  {
    id: "performance",
    action: "open-performance",
    labelKey: "nav.toolsPerf",
    descKey: "nav.toolsPerfDesc",
    iconName: "tachometer",
  },
  {
    id: "tour",
    action: "start-tour",
    labelKey: "nav.toolsTour",
    descKey: "nav.toolsTourDesc",
    iconName: "compass",
  },
];

/**
 * Real features column in the SaaS Footer.
 */
export const FOOTER_FEATURE_ITEMS = [
  {
    id: "recent",
    to: "/#recent-downloads",
    labelKey: "footer.featureRecent",
  },
  {
    id: "capcut-clean",
    to: "/download/capcut",
    labelKey: "footer.featureCapcut",
  },
  {
    id: "youtube-best",
    to: "/download/youtube",
    labelKey: "footer.featureYoutube",
  },
  {
    id: "ai-assistant",
    action: "open-ai",
    labelKey: "footer.featureAi",
  },
  {
    id: "adaptive-perf",
    action: "open-performance",
    labelKey: "footer.featurePerf",
  },
];

/**
 * Real support links in the SaaS Footer.
 */
export const FOOTER_SUPPORT_ITEMS = [
  {
    id: "guide",
    to: "/guide",
    labelKey: "footer.guideLink",
  },
  {
    id: "faq",
    to: "/#faq",
    labelKey: "footer.faqLink",
  },
  {
    id: "ai-help",
    action: "open-ai",
    labelKey: "footer.aiHelpLink",
  },
  {
    id: "contact",
    action: "open-contact",
    labelKey: "footer.contactLink",
  },
  ...(CONTACT_CONFIG.githubIssues
    ? [
        {
          id: "report-bug",
          href: CONTACT_CONFIG.githubIssues,
          external: true,
          labelKey: "footer.bugReportLink",
        },
      ]
    : []),
];

/**
 * Real legal, notice & admin links in the SaaS Footer.
 */
export const FOOTER_LEGAL_ITEMS = [
  {
    id: "copyright-notice",
    action: "open-copyright",
    labelKey: "footer.copyrightLink",
  },
  {
    id: "terms",
    to: "/guide#luu-y",
    labelKey: "footer.termsLink",
  },
  {
    id: "privacy",
    to: "/guide#luu-y",
    labelKey: "footer.privacyLink",
  },
  {
    id: "admin-analytics",
    to: "/admin/analytics",
    labelKey: "footer.adminLink",
  },
];

/**
 * Real social / contact channels derived strictly from CONTACT_CONFIG.
 */
export const FOOTER_SOCIAL_LINKS = [
  ...(AUTHOR_INFO.repoUrl
    ? [
        {
          id: "github",
          label: "GitHub",
          href: AUTHOR_INFO.repoUrl,
          external: true,
        },
      ]
    : []),
  ...(CONTACT_CONFIG.email
    ? [
        {
          id: "email",
          label: "Email",
          href: `mailto:${CONTACT_CONFIG.email}?subject=${encodeURIComponent(
            "Nhdinh Downloader"
          )}`,
          external: false,
        },
      ]
    : []),
  ...(CONTACT_CONFIG.zaloUrl
    ? [
        {
          id: "zalo",
          label: "Zalo",
          href: CONTACT_CONFIG.zaloUrl,
          external: true,
        },
      ]
    : []),
  ...(CONTACT_CONFIG.facebookUrl
    ? [
        {
          id: "facebook",
          label: "Facebook",
          href: CONTACT_CONFIG.facebookUrl,
          external: true,
        },
      ]
    : []),
  ...(CONTACT_CONFIG.telegramUrl
    ? [
        {
          id: "telegram",
          label: "Telegram",
          href: CONTACT_CONFIG.telegramUrl,
          external: true,
        },
      ]
    : []),
];
