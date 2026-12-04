export const PLATFORM_HOSTS = {
  tiktok: ["tiktok.com"],
  facebook: ["facebook.com", "fb.watch", "fb.com"],
  instagram: ["instagram.com", "instagr.am"],
  capcut: ["capcut.com"],
};

export const PLATFORM_LABELS = {
  tiktok: "TikTok",
  facebook: "Facebook",
  instagram: "Instagram",
  capcut: "CapCut",
};

const BARE_PLATFORM_URL_RE =
  /(?:^|\s)((?:[a-z0-9-]+\.)*(?:tiktok\.com|facebook\.com|fb\.watch|fb\.com|instagram\.com|instagr\.am|capcut\.com)\/\S*)/i;

/**
 * Extracts the first http(s) URL (or bare supported platform link) from raw input
 * and strips trailing share-caption punctuation.
 */
export function extractUrl(raw) {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const match = trimmed.match(/https?:\/\/\S+/i);
  let candidate = "";
  if (match) {
    candidate = match[0];
  } else {
    const bare = trimmed.match(BARE_PLATFORM_URL_RE);
    candidate = bare ? `https://${bare[1]}` : trimmed;
  }

  candidate = candidate.replace(/[,;.)\]"'<>!?]+$/, "");

  try {
    const parsed = new URL(candidate);
    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password
    ) {
      return "";
    }
    return parsed.href;
  } catch {
    return "";
  }
}

function hostMatches(hostname, allowedHosts) {
  const host = hostname.toLowerCase();
  return allowedHosts.some((h) => host === h || host.endsWith("." + h));
}

export function isValidPlatformUrl(platform, raw) {
  const allowed = PLATFORM_HOSTS[platform];
  if (!allowed) return false;
  const href = extractUrl(raw);
  if (!href) return false;
  try {
    const { hostname } = new URL(href);
    return hostMatches(hostname, allowed);
  } catch {
    return false;
  }
}

export function detectPlatform(raw) {
  const href = extractUrl(raw);
  if (!href) return null;
  try {
    const { hostname } = new URL(href);
    for (const [platform, hosts] of Object.entries(PLATFORM_HOSTS)) {
      if (hostMatches(hostname, hosts)) return platform;
    }
  } catch {
    return null;
  }
  return null;
}

export function formatDuration(seconds) {
  if (
    typeof seconds !== "number" ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  ) {
    return "";
  }
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatFileSize(bytes) {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
    return "";
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatElapsed(seconds) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
