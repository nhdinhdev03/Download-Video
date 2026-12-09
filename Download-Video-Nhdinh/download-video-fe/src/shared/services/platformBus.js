/**
 * Lightweight synchronized event bus connecting:
 * - AI Interactive Assistant (Action System)
 * - Developer X-Ray
 * - Guided Tour
 * - Toast Notifications
 */

const listeners = new Map();

export function onPlatformEvent(type, handler) {
  if (!listeners.has(type)) {
    listeners.set(type, new Set());
  }
  const set = listeners.get(type);
  set.add(handler);
  return () => {
    set.delete(handler);
    if (set.size === 0) {
      listeners.delete(type);
    }
  };
}

export function emitPlatformEvent(type, payload = {}) {
  const set = listeners.get(type);
  if (!set) return;
  for (const fn of Array.from(set)) {
    try {
      fn(payload);
    } catch {
      /* Never let one subscriber break others. */
    }
  }
}

export function showToast(message, tone = "info") {
  emitPlatformEvent("toast", {
    id: `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    message: String(message || ""),
    tone,
  });
}

let activeHighlightTimer = null;
let activeHighlightEl = null;

/**
 * Temporarily highlights a registered [data-xray="<id>"] or [data-tour="<id>"] element
 * and smoothly scrolls it into view (respecting reduced-motion).
 */
export function highlightElementById(targetId) {
  if (typeof document === "undefined" || !targetId) return false;
  const el =
    document.querySelector(`[data-xray="${targetId}"]`) ||
    document.querySelector(`[data-tour="${targetId}"]`) ||
    document.getElementById(targetId);

  if (!el) return false;

  if (activeHighlightTimer) {
    clearTimeout(activeHighlightTimer);
    activeHighlightTimer = null;
  }
  if (activeHighlightEl && activeHighlightEl !== el) {
    activeHighlightEl.classList.remove("ts-spotlight-pulse");
  }

  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView?.({
    behavior: reduced ? "auto" : "smooth",
    block: "center",
  });

  el.classList.add("ts-spotlight-pulse");
  activeHighlightEl = el;

  activeHighlightTimer = setTimeout(() => {
    el.classList.remove("ts-spotlight-pulse");
    if (activeHighlightEl === el) {
      activeHighlightEl = null;
    }
    activeHighlightTimer = null;
  }, 2600);

  return true;
}
