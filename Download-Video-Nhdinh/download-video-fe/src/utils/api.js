const { hostname, protocol } =
  typeof window !== "undefined"
    ? window.location
    : { hostname: "localhost", protocol: "http:" };

const isLocalHost =
  /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(
    hostname
  );

const envBase =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE) ||
  (typeof process !== "undefined" && process.env?.REACT_APP_API_BASE) ||
  "";

export const API_BASE = (
  envBase.trim() ||
  (isLocalHost ? `${protocol}//${hostname}:8081/api` : "/api")
).replace(/\/$/, "");

export const API_ORIGIN = API_BASE.replace(/\/api$/, "");

/**
 * Fetches backend health with a bounded 5-second timeout.
 */
export async function fetchServerHealth(externalSignal) {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onAbort, { once: true });
    }
  }
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${API_BASE}/health`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onAbort);
    }
  }
}
