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

let healthCache = { data: null, expiresAt: 0 };
let healthInFlight = null;

async function fetchServerHealth() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${API_BASE}/health`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// The shared request owns its timeout. Unmounting one consumer must not abort
// another consumer's request (including on a StrictMode remount).
export function getCachedServerHealth({ refresh = false } = {}) {
  if (healthInFlight) return healthInFlight;
  if (!refresh && healthCache.data && Date.now() < healthCache.expiresAt) {
    return Promise.resolve(healthCache.data);
  }
  healthCache.data = null;
  const request = fetchServerHealth()
    .then((data) => {
      if (healthInFlight === request) {
        healthCache = { data, expiresAt: Date.now() + 60_000 };
      }
      return data;
    })
    .finally(() => {
      if (healthInFlight === request) healthInFlight = null;
    });
  healthInFlight = request;
  return request;
}

export function resetHealthCacheForTests() {
  healthCache = { data: null, expiresAt: 0 };
  healthInFlight = null;
}
