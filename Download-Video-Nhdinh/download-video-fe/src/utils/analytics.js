import { API_BASE } from "./api";

export const VISITOR_STORAGE_KEY = "nhdinh:visitor:v1";

const PUBLIC_TRACKABLE_PATHS = new Set([
  "/",
  "/guide",
  "/download/tiktok",
  "/download/facebook",
  "/download/instagram",
  "/download/capcut",
  "/download/youtube",
]);

function randomToken(len = 12) {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID().replace(/-/g, "").slice(0, len);
    }
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(Math.ceil(len / 2));
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
        .join("")
        .slice(0, len);
    }
  } catch {
    /* Fallback to Math.random when crypto is unavailable. */
  }
  return Math.random().toString(36).slice(2, 2 + len).padEnd(len, "0");
}

let memoryVisitorId = "";
let bootId = randomToken(10);
let viewSeq = 0;
let lastTrackedPath = null;

export function getVisitorId() {
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9._:-]{6,80}$/.test(existing)) {
      memoryVisitorId = existing;
      return existing;
    }
  } catch {
    /* localStorage may be blocked in private browsing. */
  }

  if (!memoryVisitorId) {
    memoryVisitorId = `vis_${Date.now().toString(36)}_${randomToken(10)}`;
  }

  try {
    window.localStorage.setItem(VISITOR_STORAGE_KEY, memoryVisitorId);
  } catch {
    /* Keep memory fallback without interrupting user flow. */
  }
  return memoryVisitorId;
}

export function createClickId() {
  return `clk_${Date.now().toString(36)}_${randomToken(10)}`;
}

export function normalizeTrackablePath(rawPathname) {
  if (!rawPathname || typeof rawPathname !== "string") return "";
  let p = rawPathname.trim();
  const q = p.indexOf("?");
  if (q >= 0) p = p.slice(0, q);
  const hash = p.indexOf("#");
  if (hash >= 0) p = p.slice(0, hash);
  if (p.length > 1 && p.endsWith("/")) {
    p = p.slice(0, -1);
  }
  return p || "/";
}

export function isPublicTrackablePath(pathname) {
  const clean = normalizeTrackablePath(pathname);
  if (!clean) return false;
  if (clean === "/admin" || clean.startsWith("/admin/")) return false;
  return PUBLIC_TRACKABLE_PATHS.has(clean);
}

function sendAnalyticsPayload(payload) {
  try {
    if (typeof fetch !== "function") return;
    const req = fetch(`${API_BASE}/analytics/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    });
    if (req && typeof req.catch === "function") {
      req.catch(() => {
        /* Never disrupt viewing or downloading if analytics fails. */
      });
    }
  } catch {
    /* Swallow all analytics errors safely. */
  }
}

/**
 * Records a public page view once per initial page load/reload or SPA transition
 * to a different public route. Deduplicates React Strict Mode double-effects and
 * strictly ignores /admin and non-public routes.
 */
export function trackPageView(rawPathname) {
  const cleanPath = normalizeTrackablePath(rawPathname);
  if (!cleanPath) return false;

  if (!isPublicTrackablePath(cleanPath)) {
    lastTrackedPath = cleanPath;
    return false;
  }

  if (lastTrackedPath === cleanPath) {
    return false;
  }

  lastTrackedPath = cleanPath;
  viewSeq += 1;

  const slug = cleanPath === "/" ? "home" : cleanPath.replace(/^\/+/, "").replace(/[^a-zA-Z0-9_-]/g, "_");
  const eventId = `pv:${bootId}:${viewSeq}:${slug}`;

  sendAnalyticsPayload({
    eventId,
    type: "page_view",
    visitorId: getVisitorId(),
    path: cleanPath,
  });
  return true;
}

/**
 * Records a validated user-initiated download click linked to a unique clickId.
 * Never transmits full video URLs or sensitive parameters.
 */
export function trackDownloadClick({ platform, pathname, clickId }) {
  if (!platform || !clickId) return false;
  const cleanPath = isPublicTrackablePath(pathname)
    ? normalizeTrackablePath(pathname)
    : `/download/${platform}`;

  sendAnalyticsPayload({
    eventId: `click:${clickId}`,
    type: "download_click",
    visitorId: getVisitorId(),
    clickId,
    path: cleanPath,
    platform,
  });
  return true;
}

/** Test helper to reset in-memory deduplication state between Vitest cases. */
export function resetAnalyticsSessionForTests() {
  memoryVisitorId = "";
  bootId = randomToken(10);
  viewSeq = 0;
  lastTrackedPath = null;
}
