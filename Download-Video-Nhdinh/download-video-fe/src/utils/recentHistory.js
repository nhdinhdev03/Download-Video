import { extractUrl, PLATFORM_HOSTS } from "./validateUrl";

export const RECENT_STORAGE_KEY = "nhdinh-downloader:recent:v1";
export const MAX_RECENT_ITEMS = 20;
export const RECENT_UPDATED_EVENT = "nhdinh:recent-updated";

const VALID_PLATFORMS = new Set(Object.keys(PLATFORM_HOSTS));
const MAX_THUMBNAIL_LEN = 1024;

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

function sanitizeThumbnail(rawThumb) {
  if (typeof rawThumb !== "string") return "";
  const trimmed = rawThumb.trim();
  if (!trimmed || trimmed.length > MAX_THUMBNAIL_LEN) return "";
  if (trimmed.startsWith("/api/thumbnail?url=")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return "";
  }
  return "";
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
  const thumbnail = sanitizeThumbnail(raw.thumbnail);
  const item = { url, platform, title, readyAt };
  if (thumbnail) {
    item.thumbnail = thumbnail;
  }
  return item;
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

function dedupeAndSort(rawList) {
  const deduped = new Map();
  for (const entry of rawList) {
    const clean = sanitizeItem(entry);
    if (!clean) continue;
    const key = normalizeRecentUrl(clean.url);
    if (!key) continue;
    const existing = deduped.get(key);
    if (!existing || clean.readyAt > existing.readyAt) {
      const merged = {
        url: clean.url,
        platform: clean.platform,
        title: clean.title || existing?.title || "",
        readyAt: clean.readyAt,
      };
      const thumb = clean.thumbnail || existing?.thumbnail || "";
      if (thumb) {
        merged.thumbnail = thumb;
      }
      deduped.set(key, merged);
    }
  }

  return Array.from(deduped.values())
    .sort((a, b) => b.readyAt - a.readyAt)
    .slice(0, MAX_RECENT_ITEMS);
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

  return dedupeAndSort(parsed);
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

export function addRecentItem({
  url,
  platform,
  title = "",
  thumbnail = "",
  readyAt = Date.now(),
}) {
  const clean = sanitizeItem({ url, platform, title, thumbnail, readyAt });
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
  const thumb = clean.thumbnail || existing?.thumbnail || "";
  if (thumb) {
    merged.thumbnail = thumb;
  }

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

/**
 * Restores a previously snapshotted history list (used by Undo after delete/clear).
 */
export function restoreRecentHistory(snapshot) {
  if (!Array.isArray(snapshot) || snapshot.length === 0) {
    return clearRecentHistory();
  }
  const cleanList = dedupeAndSort(snapshot);
  if (cleanList.length === 0) {
    return clearRecentHistory();
  }
  writeRecentHistory(cleanList);
  emitUpdated();
  return cleanList;
}

/**
 * Groups history items by local calendar boundaries:
 * Today, Yesterday, Last 7 days, and Earlier.
 */
export function groupRecentByDate(items, now = Date.now()) {
  if (!Array.isArray(items) || items.length === 0) return [];

  const ref = new Date(now);
  const startOfToday = new Date(
    ref.getFullYear(),
    ref.getMonth(),
    ref.getDate()
  ).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOfLast7Days = startOfToday - 7 * 24 * 60 * 60 * 1000;

  const buckets = {
    today: [],
    yesterday: [],
    last7Days: [],
    earlier: [],
  };

  for (const item of items) {
    const ts = Number(item?.readyAt) || 0;
    if (ts >= startOfToday) {
      buckets.today.push(item);
    } else if (ts >= startOfYesterday) {
      buckets.yesterday.push(item);
    } else if (ts >= startOfLast7Days) {
      buckets.last7Days.push(item);
    } else {
      buckets.earlier.push(item);
    }
  }

  return ["today", "yesterday", "last7Days", "earlier"]
    .filter((id) => buckets[id].length > 0)
    .map((id) => ({ id, items: buckets[id] }));
}
