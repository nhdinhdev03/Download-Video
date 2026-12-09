const env =
  (typeof import.meta !== "undefined" && import.meta.env) || {};

/**
 * Contact & support channels displayed in the floating "Liên hệ" widget.
 * Override any channel via Vite env variables (VITE_CONTACT_*) without editing UI code.
 */
export const CONTACT_CONFIG = {
  email: (env.VITE_CONTACT_EMAIL || "nhdinh.dev03@gmail.com").trim(),
  githubIssues: (
    env.VITE_CONTACT_GITHUB ||
    "https://github.com/nhdinhdev03/Download-Video/issues"
  ).trim(),
  zaloUrl: (env.VITE_CONTACT_ZALO || "").trim(),
  facebookUrl: (env.VITE_CONTACT_FACEBOOK || "").trim(),
  telegramUrl: (env.VITE_CONTACT_TELEGRAM || "").trim(),
};
