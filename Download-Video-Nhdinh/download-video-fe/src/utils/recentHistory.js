import { extractUrl } from "./validateUrl";

export const RECENT_STORAGE_KEY = "nhdinh-downloader:recent:v1";
export const MAX_RECENT_ITEMS = 20;
export const RECENT_UPDATED_EVENT = "nhdinh:recent-updated";

const VALID_PLATFORMS = new Set([
  "tiktok",
  "facebook",
  "instagram",
  "capcut",
  "youtube",
]);

/**
 * Normalizes a source URL for deduplication: lowercases protocol and hostname
 * only (preserving case-sensitive path IDs and query strings) and strips a
 * single trailing slash on non-root paths.
 */
export function normalizeRecentUrl(rawUrl) {
  const cleaned = extractUrl(rawUrl);
  if (!cleaned) return "";
  try {
    const parsed = new URL(cleaned);
    const protocol = parsed.protocol.toLowerCase();
    const host = parsed.host.toLowerCase();
    let pathname = parsed.pathname || "/";
    if (pathname.length > 1 && pathname.endsWith("/")) {
      pathname = pathname.slice(0, -1);
    }
    return `${protocol}//${host}${pathname}${parsed.search}`;
  } catch {
    return cleaned.trim();
  }
}

/**
 * Produces a concise display link when a video has no title,
 * while never mutating the full original URL stored for copy & re-download.
 */
export function formatShortUrl(rawUrl, maxLength = 48) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const stripped = rawUrl.trim().replace(/^https?:\/\/(www\.)?/i, "");
  if (stripped.length <= maxLength) return stripped;
  return `${stripped.slice(0, Math.max(12, maxLength - 1))}…`;
}

function sanitizeItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const url = extractUrl(raw.url);
  if (!url) return null;
  const platform =
    typeof raw.platform === "string" ? raw.platform.toLowerCase().trim() : "";
  if (!VALID_PLATFORMS.has(platform)) return null;
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const readyAt =
    typeof raw.readyAt === "number" &&
    Number.isFinite(raw.readyAt) &&
    raw.readyAt > 0
      ? raw.readyAt
      : Date.now();
  return { url, platform, title, readyAt };
}

function emitUpdated() {
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent(RECENT_UPDATED_EVENT));
    } catch {
      /* Ignore CustomEvent issues in restricted environments. */
    }
  }
}

export function readRecentHistory() {
  if (typeof window === "undefined") return [];
  let rawText = null;
  try {
    rawText = window.localStorage.getItem(RECENT_STORAGE_KEY);
  } catch {
    return [];
  }
  if (!rawText) return [];

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const deduped = new Map();
  for (const entry of parsed) {
    const clean = sanitizeItem(entry);
    if (!clean) continue;
    const key = normalizeRecentUrl(clean.url);
    if (!key) continue;
    const existing = deduped.get(key);
    if (!existing || clean.readyAt > existing.readyAt) {
      deduped.set(key, {
        ...clean,
        title: clean.title || existing?.title || "",
      });
    }
  }

  return Array.from(deduped.values())
    .sort((a, b) => b.readyAt - a.readyAt)
    .slice(0, MAX_RECENT_ITEMS);
}

function writeRecentHistory(items) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function addRecentItem({ url, platform, title = "", readyAt = Date.now() }) {
  const clean = sanitizeItem({ url, platform, title, readyAt });
  if (!clean) return readRecentHistory();

  const current = readRecentHistory();
  const targetKey = normalizeRecentUrl(clean.url);
  const existing = current.find(
    (item) => normalizeRecentUrl(item.url) === targetKey
  );

  const merged = {
    url: clean.url,
    platform: clean.platform,
    title: clean.title || existing?.title || "",
    readyAt: clean.readyAt,
  };

  const next = [
    merged,
    ...current.filter((item) => normalizeRecentUrl(item.url) !== targetKey),
  ].slice(0, MAX_RECENT_ITEMS);

  writeRecentHistory(next);
  emitUpdated();
  return next;
}

export function removeRecentItem(targetUrl) {
  const targetKey = normalizeRecentUrl(targetUrl);
  if (!targetKey) return readRecentHistory();

  const current = readRecentHistory();
  const next = current.filter(
    (item) => normalizeRecentUrl(item.url) !== targetKey
  );

  writeRecentHistory(next);
  emitUpdated();
  return next;
}

export function clearRecentHistory() {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(RECENT_STORAGE_KEY);
    } catch {
      /* Ignore blocked storage. */
    }
  }
  emitUpdated();
  return [];
}
