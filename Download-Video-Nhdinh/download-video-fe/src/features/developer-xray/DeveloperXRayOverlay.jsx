import { useEffect, useSyncExternalStore } from "react";
import { FaTachometerAlt, FaTimes, FaWifi } from "react-icons/fa";
import { useI18n } from "../../i18n/I18nContext";
import {
  getMetricsSnapshot,
  subscribeMetrics,
} from "../performance/metricsStore";
import {
  PERF_MODES,
  usePlatformSettings,
} from "../performance/PlatformSettingsContext";
import { useDeveloperXRay } from "./DeveloperXRayContext";
import "./DeveloperXRay.scss";

export default function DeveloperXRayOverlay() {
  const { t } = useI18n();
  const { enabled, closeXRay } = useDeveloperXRay();
  const {
    perfPreference,
    effectivePerf,
    setPerfPreference,
    fontScale,
    setFontScale,
  } = usePlatformSettings();

  const metrics = useSyncExternalStore(
    subscribeMetrics,
    getMetricsSnapshot,
    getMetricsSnapshot
  );

  // Escape closes the performance panel cleanly
  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
          return;
        }
        e.preventDefault();
        closeXRay(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, closeXRay]);

  if (!enabled) return null;

  return (
    <aside
      className="ts-xray-dock"
      role="region"
      aria-label={t("xray.tabPerformance")}
    >
      <header className="ts-xray-head">
        <div className="ts-xray-brand">
          <span className="ts-xray-badge">
            <FaTachometerAlt size={12} aria-hidden="true" />
            <span>{t("xray.tabPerformance")}</span>
          </span>
          <span className="ts-xray-safe-pill">
            {t("xray.runningMode")} <code>{effectivePerf.toUpperCase()}</code>
          </span>
        </div>

        <button
          type="button"
          className="ts-xray-close"
          onClick={() => closeXRay(true)}
          aria-label={t("xray.closeAria")}
          title={t("xray.closeTitle")}
        >
          <FaTimes size={13} aria-hidden="true" />
        </button>
      </header>

      <div className="ts-xray-body">
        <div className="ts-xray-perf">
          <div className="ts-xray-perf-top">
            {/* Adaptive Performance & Readability Optimization Controls */}
            <div className="ts-xray-adaptive">
              <div className="ts-xray-adaptive-head">
                <strong>Adaptive Performance</strong>
                <span>
                  {t("xray.runningMode")}{" "}
                  <code>{effectivePerf.toUpperCase()}</code>
                </span>
              </div>
              <div
                className="ts-xray-adaptive-pills"
                role="group"
                aria-label={t("xray.perfAria")}
              >
                {PERF_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={perfPreference === m}
                    className={perfPreference === m ? "is-active" : ""}
                    onClick={() => setPerfPreference(m)}
                  >
                    {m.toUpperCase()}
                  </button>
                ))}
              </div>
              <div className="ts-xray-font-row">
                <span>{t("xray.fontScaleLabel")}</span>
                <div className="ts-xray-font-pills" role="group" aria-label={t("xray.fontScaleLabel")}>
                  <button
                    type="button"
                    aria-pressed={fontScale === "normal"}
                    className={fontScale === "normal" ? "is-active" : ""}
                    onClick={() => setFontScale("normal")}
                  >
                    100%
                  </button>
                  <button
                    type="button"
                    aria-pressed={fontScale === "large"}
                    className={fontScale === "large" ? "is-active" : ""}
                    onClick={() => setFontScale("large")}
                  >
                    112%
                  </button>
                </div>
              </div>
            </div>

            {/* Live Measurable Telemetry Cards */}
            <div className="ts-xray-metrics-grid">
              <div className="ts-xray-metric">
                <span>{t("xray.netStatus")}</span>
                <strong>
                  <FaWifi size={12} aria-hidden="true" />{" "}
                  {metrics.online ? t("xray.online") : t("xray.offline")}
                </strong>
                <small>{t("xray.realData")}</small>
              </div>
              <div className="ts-xray-metric">
                <span>{t("xray.sessionReqs")}</span>
                <strong>{metrics.totalRequests}</strong>
                <small>
                  {t("xray.avgLabel", {
                    value: metrics.avgDurationMs
                      ? `${metrics.avgDurationMs}ms`
                      : "—",
                  })}
                </small>
              </div>
              <div className="ts-xray-metric">
                <span>{t("xray.pageLoadLabel")}</span>
                <strong>
                  {metrics.vitals.pageLoadMs
                    ? `${metrics.vitals.pageLoadMs}ms`
                    : "—"}
                </strong>
                <small>
                  TTFB:{" "}
                  {metrics.vitals.ttfbMs !== null
                    ? `${metrics.vitals.ttfbMs}ms`
                    : "—"}
                </small>
              </div>
              <div className="ts-xray-metric">
                <span>Core Web Vitals</span>
                <strong>
                  LCP:{" "}
                  {metrics.vitals.lcpMs !== null
                    ? `${metrics.vitals.lcpMs}ms`
                    : "—"}
                </strong>
                <small>
                  CLS: {metrics.vitals.cls !== null ? metrics.vitals.cls : "—"} ·
                  INP:{" "}
                  {metrics.vitals.inpMs !== null
                    ? `${metrics.vitals.inpMs}ms`
                    : "—"}
                </small>
              </div>
            </div>
          </div>

          <div className="ts-xray-req-log">
            <div className="ts-xray-req-head">
              <strong>{t("xray.recentApiTitle")}</strong>
            </div>
            {metrics.requests.length === 0 ? (
              <p className="ts-xray-muted">{t("xray.recentApiEmpty")}</p>
            ) : (
              <ul>
                {metrics.requests.slice(0, 6).map((r) => (
                  <li key={r.id}>
                    <span className="ts-xray-origin is-real">
                      {t("xray.originReal")}
                    </span>
                    <code>
                      {r.method} {r.path}
                    </code>
                    <span className={r.ok ? "is-ok" : "is-err"}>
                      {r.status || "ERR"} · {r.durationMs}ms
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
