/**
 * Lightweight external telemetry store for Developer X-Ray Performance Inspector.
 * - Captures ONLY public-safe API timing (strips query params, strictly excludes /admin/*).
 * - Observes real Core Web Vitals (LCP, CLS, TTFB, INP) using feature-detected PerformanceObserver.
 * - Pauses subscriber notifications when panel has zero listeners or tab is hidden.
 * - Strictly distinguishes real measurements ("real") from sandbox simulations ("simulated").
 */

const MAX_REQUEST_LOG = 24;

let state = {
  requests: [],
  totalRequests: 0,
  avgDurationMs: 0,
  lastDurationMs: null,
  online: typeof navigator !== "undefined" ? navigator.onLine !== false : true,
  vitals: {
    pageLoadMs: null,
    ttfbMs: null,
    lcpMs: null,
    cls: null,
    inpMs: null,
  },
  origin: "real",
};

const listeners = new Set();
let installed = false;
let vitalsInstalled = false;
let observers = [];

function emit() {
  if (listeners.size === 0) return;
  if (typeof document !== "undefined" && document.hidden) return;
  for (const fn of listeners) {
    fn();
  }
}

function sanitizeApiPath(rawUrl) {
  try {
    const parsed = new URL(
      String(rawUrl),
      typeof window !== "undefined" ? window.location.origin : "http://localhost"
    );
    const p = parsed.pathname || "/";
    // Security rule: never log admin endpoints or sensitive paths in public X-Ray telemetry
    if (p.includes("/admin")) return null;
    if (!p.includes("/api/")) return null;
    return p;
  } catch {
    return null;
  }
}

export function recordApiMetric({
  method = "GET",
  path,
  status,
  durationMs,
  ok,
  simulated = false,
}) {
  if (!path) return;
  const entry = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    method: String(method || "GET").toUpperCase(),
    path,
    status: Number(status || 0),
    durationMs: Math.max(0, Math.round(Number(durationMs || 0))),
    ok: Boolean(ok),
    at: Date.now(),
    origin: simulated ? "simulated" : "real",
  };

  const nextRequests = [entry, ...state.requests].slice(0, MAX_REQUEST_LOG);
  const realEntries = nextRequests.filter((r) => r.origin === "real");
  const avg =
    realEntries.length > 0
      ? Math.round(
          realEntries.reduce((acc, r) => acc + r.durationMs, 0) /
            realEntries.length
        )
      : state.avgDurationMs;

  state = {
    ...state,
    requests: nextRequests,
    totalRequests: simulated ? state.totalRequests : state.totalRequests + 1,
    avgDurationMs: avg,
    lastDurationMs: simulated ? state.lastDurationMs : entry.durationMs,
  };
  emit();
}

export function installMetricsObserver() {
  if (installed || typeof window === "undefined") return;
  installed = true;

  // Track real online/offline status
  const updateOnline = () => {
    state = { ...state, online: navigator.onLine !== false };
    emit();
  };
  window.addEventListener("online", updateOnline);
  window.addEventListener("offline", updateOnline);

  // Measure real public API requests without modifying headers, payloads, or behavior.
  // Skip monkey-patching window.fetch during automated Vitest runs so spies remain isolated.
  const isVitest =
    typeof import.meta !== "undefined" && import.meta.env?.MODE === "test";
  if (
    !isVitest &&
    typeof window.fetch === "function" &&
    !window.fetch.__nhdinhWrapped
  ) {
    const origFetch = window.fetch.bind(window);
    const wrapped = async function nhdinhFetch(input, init) {
      const safePath = sanitizeApiPath(
        typeof input === "string" ? input : input?.url
      );
      if (!safePath) {
        return origFetch(input, init);
      }
      const method = (init?.method || input?.method || "GET").toUpperCase();
      const start = performance.now();
      try {
        const res = await origFetch(input, init);
        recordApiMetric({
          method,
          path: safePath,
          status: res.status,
          durationMs: performance.now() - start,
          ok: res.ok,
          simulated: false,
        });
        return res;
      } catch (err) {
        if (err?.name !== "AbortError") {
          recordApiMetric({
            method,
            path: safePath,
            status: 0,
            durationMs: performance.now() - start,
            ok: false,
            simulated: false,
          });
        }
        throw err;
      }
    };
    wrapped.__nhdinhWrapped = true;
    window.fetch = wrapped;
  }
}

function ensureVitalsObservers() {
  if (vitalsInstalled || typeof window === "undefined") return;
  vitalsInstalled = true;

  try {
    const navEntries = performance.getEntriesByType?.("navigation");
    const nav = navEntries && navEntries[0];
    if (nav) {
      const ttfb = Math.round(Math.max(0, nav.responseStart - nav.requestStart));
      const load =
        nav.loadEventEnd > 0
          ? Math.round(nav.loadEventEnd - nav.startTime)
          : Math.round(nav.domContentLoadedEventEnd - nav.startTime);
      state = {
        ...state,
        vitals: {
          ...state.vitals,
          ttfbMs: Number.isFinite(ttfb) ? ttfb : null,
          pageLoadMs: Number.isFinite(load) && load > 0 ? load : null,
        },
      };
    }
  } catch {
    /* Navigation timing unsupported. */
  }

  if (typeof PerformanceObserver === "undefined") return;

  const supported = PerformanceObserver.supportedEntryTypes || [];

  if (supported.includes("largest-contentful-paint")) {
    try {
      const po = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) {
          state = {
            ...state,
            vitals: { ...state.vitals, lcpMs: Math.round(last.startTime) },
          };
          emit();
        }
      });
      po.observe({ type: "largest-contentful-paint", buffered: true });
      observers.push(po);
    } catch {
      /* Ignore unsupported observer. */
    }
  }

  if (supported.includes("layout-shift")) {
    try {
      let clsTotal = 0;
      const po = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) {
            clsTotal += entry.value;
          }
        }
        state = {
          ...state,
          vitals: { ...state.vitals, cls: Number(clsTotal.toFixed(3)) },
        };
        emit();
      });
      po.observe({ type: "layout-shift", buffered: true });
      observers.push(po);
    } catch {
      /* Ignore unsupported observer. */
    }
  }

  if (supported.includes("event")) {
    try {
      let maxInp = 0;
      const po = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.interactionId && entry.duration > maxInp) {
            maxInp = Math.round(entry.duration);
          }
        }
        if (maxInp > 0) {
          state = {
            ...state,
            vitals: { ...state.vitals, inpMs: maxInp },
          };
          emit();
        }
      });
      po.observe({ type: "event", buffered: true, durationThreshold: 16 });
      observers.push(po);
    } catch {
      /* Ignore unsupported observer. */
    }
  }
}

export function subscribeMetrics(listener) {
  installMetricsObserver();
  ensureVitalsObservers();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getMetricsSnapshot() {
  return state;
}
