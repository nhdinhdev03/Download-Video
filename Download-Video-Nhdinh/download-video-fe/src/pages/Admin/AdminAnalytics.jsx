import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FaChartBar,
  FaCheckCircle,
  FaClock,
  FaDownload,
  FaExclamationTriangle,
  FaEye,
  FaHome,
  FaLock,
  FaRedo,
  FaShieldAlt,
  FaSignOutAlt,
  FaUsers,
} from "react-icons/fa";
import { Link } from "react-router-dom";
import { PLATFORMS_LIST } from "../../config/platforms";
import { useI18n } from "../../i18n/I18nContext";
import { API_BASE } from "../../utils/api";
import "./AdminAnalytics.scss";

export const ADMIN_TOKEN_STORAGE_KEY = "nhdinh:admin:token:v1";

const PRESETS = ["today", "7d", "30d", "custom"];

function readSavedToken() {
  try {
    return window.sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function saveToken(token) {
  try {
    if (token) {
      window.sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    }
  } catch {
    /* sessionStorage can be restricted; keep in-memory state. */
  }
}

function todayVietnamIso() {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    /* Fallback to UTC offset +7 */
  }
  const vn = new Date(Date.now() + 7 * 3600 * 1000);
  return vn.toISOString().slice(0, 10);
}

function shiftIsoDate(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatVietnamDateTime(isoString) {
  if (!isoString) return "—";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(dt);
  } catch {
    return isoString;
  }
}

function formatNumber(val) {
  const num = Number(val || 0);
  try {
    return new Intl.NumberFormat("vi-VN").format(num);
  } catch {
    return String(num);
  }
}

function AnalyticsTrendChart({ series, granularity, t }) {
  const [activeIndex, setActiveIndex] = useState(null);

  const safeSeries = Array.isArray(series) ? series : [];
  const hasActivity = safeSeries.some(
    (item) => (item.pageViews || 0) > 0 || (item.downloadClicks || 0) > 0
  );

  const maxVal = useMemo(() => {
    let max = 0;
    for (const item of safeSeries) {
      if (item.pageViews > max) max = item.pageViews;
      if (item.downloadClicks > max) max = item.downloadClicks;
    }
    if (max <= 4) return 4;
    return Math.ceil(max / 4) * 4;
  }, [safeSeries]);

  const width = 760;
  const height = 248;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const count = safeSeries.length;
  const xAt = (idx) => {
    if (count <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (count - 1)) * plotW;
  };
  const yAt = (v) => padTop + plotH - (Math.max(0, v) / maxVal) * plotH;

  const pvPoints = safeSeries
    .map((item, idx) => `${xAt(idx).toFixed(1)},${yAt(item.pageViews || 0).toFixed(1)}`)
    .join(" ");
  const clickPoints = safeSeries
    .map(
      (item, idx) =>
        `${xAt(idx).toFixed(1)},${yAt(item.downloadClicks || 0).toFixed(1)}`
    )
    .join(" ");

  const pvArea =
    count > 0
      ? `M ${xAt(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} ` +
        safeSeries
          .map(
            (item, idx) =>
              `L ${xAt(idx).toFixed(1)} ${yAt(item.pageViews || 0).toFixed(1)}`
          )
          .join(" ") +
        ` L ${xAt(count - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const labelStep = useMemo(() => {
    if (count <= 8) return 1;
    if (count <= 16) return 2;
    if (count <= 31) return 4;
    return Math.ceil(count / 8);
  }, [count]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    val: Math.round(maxVal * ratio),
    y: padTop + plotH * (1 - ratio),
  }));

  const focusedItem =
    activeIndex !== null && safeSeries[activeIndex]
      ? safeSeries[activeIndex]
      : null;

  return (
    <section className="ts-adm-panel ts-adm-chart-panel">
      <div className="ts-adm-panel-head">
        <div>
          <h2>{t("adminAnalytics.chartTitle")}</h2>
          <p className="ts-adm-panel-sub">
            {granularity === "hour"
              ? t("adminAnalytics.chartSubtitleHour")
              : t("adminAnalytics.chartSubtitleDay")}
          </p>
        </div>

        <div className="ts-adm-chart-legend">
          <span className="ts-adm-legend-item is-pv">
            <i aria-hidden="true" />
            {t("adminAnalytics.seriesPageViews")}
          </span>
          <span className="ts-adm-legend-item is-click">
            <i aria-hidden="true" />
            {t("adminAnalytics.seriesClicks")}
          </span>
        </div>
      </div>

      {focusedItem && (
        <div className="ts-adm-chart-readout" role="status" aria-live="polite">
          <strong>{focusedItem.label}</strong>
          <span>
            {t("adminAnalytics.seriesPageViews")}:{" "}
            <b>{formatNumber(focusedItem.pageViews)}</b>
          </span>
          <span>
            {t("adminAnalytics.seriesClicks")}:{" "}
            <b>{formatNumber(focusedItem.downloadClicks)}</b>
          </span>
        </div>
      )}

      {!hasActivity ? (
        <div className="ts-adm-chart-empty">
          <p>{t("adminAnalytics.chartNoActivity")}</p>
        </div>
      ) : (
        <div className="ts-adm-chart-wrap">
          <svg
            className="ts-adm-svg"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={t("adminAnalytics.chartAria")}
            onMouseLeave={() => setActiveIndex(null)}
          >
            <defs>
              <linearGradient id="tsAdmPvFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--ts-accent)" stopOpacity="0.22" />
                <stop offset="100%" stopColor="var(--ts-accent)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {yTicks.map((tick) => (
              <g key={tick.val}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={tick.y}
                  y2={tick.y}
                  className="ts-adm-gridline"
                />
                <text
                  x={padLeft - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="ts-adm-axis-text"
                >
                  {tick.val}
                </text>
              </g>
            ))}

            {pvArea && <path d={pvArea} fill="url(#tsAdmPvFill)" />}

            {count > 1 && (
              <>
                <polyline
                  points={pvPoints}
                  fill="none"
                  className="ts-adm-line-pv"
                />
                <polyline
                  points={clickPoints}
                  fill="none"
                  className="ts-adm-line-click"
                />
              </>
            )}

            {safeSeries.map((item, idx) => {
              const cx = xAt(idx);
              const cyPv = yAt(item.pageViews || 0);
              const cyClick = yAt(item.downloadClicks || 0);
              const isSelected = activeIndex === idx;
              const showLabel = idx % labelStep === 0 || idx === count - 1;
              const hitW = count > 1 ? plotW / (count - 1) : plotW;

              return (
                <g key={item.key}>
                  {isSelected && (
                    <line
                      x1={cx}
                      x2={cx}
                      y1={padTop}
                      y2={padTop + plotH}
                      className="ts-adm-guide-line"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cyPv}
                    r={isSelected ? 5 : count <= 14 ? 3.2 : 2.2}
                    className="ts-adm-dot-pv"
                  />
                  <circle
                    cx={cx}
                    cy={cyClick}
                    r={isSelected ? 5 : count <= 14 ? 3.2 : 2.2}
                    className="ts-adm-dot-click"
                  />
                  {showLabel && (
                    <text
                      x={cx}
                      y={height - 10}
                      textAnchor="middle"
                      className="ts-adm-axis-text"
                    >
                      {item.label}
                    </text>
                  )}
                  <rect
                    x={Math.max(padLeft, cx - hitW / 2)}
                    y={padTop}
                    width={Math.max(12, hitW)}
                    height={plotH}
                    fill="transparent"
                    className="ts-adm-hit"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => setActiveIndex(idx)}
                  >
                    <title>
                      {`${item.label} — ${t("adminAnalytics.seriesPageViews")}: ${
                        item.pageViews
                      }, ${t("adminAnalytics.seriesClicks")}: ${item.downloadClicks}`}
                    </title>
                  </rect>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </section>
  );
}

export default function AdminAnalytics() {
  const { t } = useI18n();

  const [token, setToken] = useState(readSavedToken);
  const [authState, setAuthState] = useState(() =>
    readSavedToken() ? "checking" : "unauthenticated"
  );
  const [adminUser, setAdminUser] = useState("");

  // Login form state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");

  // Filter state (dates aligned to Asia/Ho_Chi_Minh)
  const defaultTo = useMemo(() => todayVietnamIso(), []);
  const defaultFrom = useMemo(() => shiftIsoDate(defaultTo, -6), [defaultTo]);

  const [preset, setPreset] = useState("7d");
  const [draftFrom, setDraftFrom] = useState(defaultFrom);
  const [draftTo, setDraftTo] = useState(defaultTo);
  const [appliedCustom, setAppliedCustom] = useState({
    from: defaultFrom,
    to: defaultTo,
  });
  const [customValidationError, setCustomValidationError] = useState("");
  const [platform, setPlatform] = useState("all");

  // Summary data state
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);
  const abortRef = useRef(null);

  const clearSession = useCallback((message = "") => {
    saveToken("");
    setToken("");
    setAdminUser("");
    setSummary(null);
    setAuthState("unauthenticated");
    if (message) {
      setLoginError(message);
    }
  }, []);

  // Verify existing admin session on mount
  useEffect(() => {
    if (!token || authState !== "checking") return undefined;
    const controller = new AbortController();
    fetch(`${API_BASE}/admin/auth/me`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.authenticated) {
          setAdminUser(data.username || "admin");
          setAuthState("authenticated");
        } else {
          clearSession(
            res.status === 401 || res.status === 403
              ? data.error || t("adminAnalytics.sessionExpired")
              : ""
          );
        }
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        clearSession(t("adminAnalytics.loginNetworkError"));
      });
    return () => controller.abort();
  }, [token, authState, clearSession, t]);

  // Fetch analytics summary whenever authenticated or filters change
  useEffect(() => {
    if (authState !== "authenticated" || !token) return undefined;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const params = new URLSearchParams();
    params.set("preset", preset);
    params.set("platform", platform);
    if (preset === "custom") {
      params.set("from", appliedCustom.from);
      params.set("to", appliedCustom.to);
    }

    setLoading(true);
    setError("");

    fetch(`${API_BASE}/admin/analytics/summary?${params.toString()}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (controller.signal.aborted) return;
        if (res.status === 401 || res.status === 403) {
          clearSession(data.error || t("adminAnalytics.sessionExpired"));
          return;
        }
        if (!res.ok) {
          setError(data.error || t("adminAnalytics.errorTitle"));
          return;
        }
        setSummary(data);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setError(t("adminAnalytics.loginNetworkError"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    authState,
    token,
    preset,
    platform,
    appliedCustom.from,
    appliedCustom.to,
    reloadNonce,
    clearSession,
    t,
  ]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (loginBusy) return;
    setLoginBusy(true);
    setLoginError("");

    try {
      const res = await fetch(`${API_BASE}/admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setLoginError(data.error || t("adminAnalytics.loginDefaultError"));
        return;
      }
      saveToken(data.token);
      setToken(data.token);
      setAdminUser(data.username || username.trim());
      setPassword("");
      setAuthState("authenticated");
    } catch {
      setLoginError(t("adminAnalytics.loginNetworkError"));
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    const activeToken = token;
    clearSession("");
    if (!activeToken) return;
    try {
      await fetch(`${API_BASE}/admin/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${activeToken}` },
      });
    } catch {
      /* Ignore network errors on sign-out. */
    }
  };

  const handleApplyCustomRange = (e) => {
    e.preventDefault();
    if (!draftFrom || !draftTo || draftFrom > draftTo) {
      setCustomValidationError(t("adminAnalytics.customDateError"));
      return;
    }
    setCustomValidationError("");
    setAppliedCustom({ from: draftFrom, to: draftTo });
    setPreset("custom");
  };

  const platformIcons = useMemo(() => {
    const map = {};
    for (const item of PLATFORMS_LIST) {
      map[item.id] = item;
    }
    return map;
  }, []);

  if (authState === "checking") {
    return (
      <div className="ts-adm-page">
        <div className="ts-wrap">
          <div className="ts-adm-auth-card" role="status" aria-busy="true">
            <span className="ts-adm-spinner" aria-hidden="true" />
            <p>{t("adminAnalytics.checkingSession")}</p>
          </div>
        </div>
      </div>
    );
  }

  if (authState !== "authenticated") {
    return (
      <div className="ts-adm-page">
        <div className="ts-wrap">
          <section className="ts-adm-auth-card">
            <div className="ts-adm-auth-head">
              <span className="ts-adm-eyebrow">
                <FaShieldAlt aria-hidden="true" />
                {t("adminAnalytics.loginEyebrow")}
              </span>
              <h1>{t("adminAnalytics.loginTitle")}</h1>
              <p>{t("adminAnalytics.loginDesc")}</p>
            </div>

            {loginError && (
              <div className="ts-adm-alert is-error" role="alert">
                <FaExclamationTriangle aria-hidden="true" />
                <span>{loginError}</span>
              </div>
            )}

            <form className="ts-adm-login-form" onSubmit={handleLogin}>
              <label className="ts-adm-field">
                <span>{t("adminAnalytics.usernameLabel")}</span>
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t("adminAnalytics.usernamePlaceholder")}
                  required
                />
              </label>

              <label className="ts-adm-field">
                <span>{t("adminAnalytics.passwordLabel")}</span>
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("adminAnalytics.passwordPlaceholder")}
                  required
                />
              </label>

              <button
                type="submit"
                className="ts-btn ts-btn-accent ts-adm-submit"
                disabled={loginBusy}
              >
                <FaLock aria-hidden="true" />
                <span>
                  {loginBusy
                    ? t("adminAnalytics.loginBusy")
                    : t("adminAnalytics.loginSubmit")}
                </span>
              </button>
            </form>
          </section>
        </div>
      </div>
    );
  }

  const totals = summary?.totals || {
    pageViews: 0,
    uniqueVisitors: 0,
    downloadClicks: 0,
    filesReady: 0,
    downloadFailed: 0,
  };
  const isEmpty =
    !loading &&
    !error &&
    summary &&
    totals.pageViews === 0 &&
    totals.uniqueVisitors === 0 &&
    totals.downloadClicks === 0 &&
    totals.filesReady === 0 &&
    totals.downloadFailed === 0;

  const recordingTimeFormatted = formatVietnamDateTime(
    summary?.recordingStartedAt
  );

  return (
    <div className="ts-adm-page">
      <div className="ts-wrap">
        {/* Admin Shell Menu */}
        <nav
          className="ts-adm-menu"
          aria-label={t("adminAnalytics.menuAria")}
        >
          <div className="ts-adm-menu-left">
            <span className="ts-adm-brand-pill">
              <FaShieldAlt aria-hidden="true" />
              <span>{t("adminAnalytics.adminLabel")}</span>
            </span>
            <Link
              to="/admin/analytics"
              className="ts-adm-nav-item is-active"
              aria-current="page"
            >
              <FaChartBar aria-hidden="true" />
              <span>{t("adminAnalytics.navStats")}</span>
            </Link>
          </div>

          <div className="ts-adm-menu-right">
            <span className="ts-adm-user-tag">@{adminUser}</span>
            <Link to="/" className="ts-adm-ghost-btn">
              <FaHome aria-hidden="true" />
              <span>{t("adminAnalytics.backHome")}</span>
            </Link>
            <button
              type="button"
              className="ts-adm-ghost-btn"
              onClick={handleLogout}
            >
              <FaSignOutAlt aria-hidden="true" />
              <span>{t("adminAnalytics.logout")}</span>
            </button>
          </div>
        </nav>

        {/* Header + Scope Metadata */}
        <header className="ts-adm-header">
          <div className="ts-adm-title-block">
            <h1>{t("adminAnalytics.pageTitle")}</h1>
            <p className="ts-adm-sub">{t("adminAnalytics.pageSubtitle")}</p>
            <div className="ts-adm-meta-row">
              <span className="ts-adm-meta-chip">
                <FaClock aria-hidden="true" />
                {t("adminAnalytics.timezoneLabel")}
              </span>
              {summary?.recordingStartedAt && (
                <span className="ts-adm-meta-chip">
                  {t("adminAnalytics.recordingSince", {
                    time: recordingTimeFormatted,
                  })}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            className="ts-btn ts-adm-refresh-btn"
            onClick={() => setReloadNonce((n) => n + 1)}
            disabled={loading}
          >
            <FaRedo className={loading ? "ts-spin" : ""} aria-hidden="true" />
            <span>
              {loading
                ? t("adminAnalytics.refreshing")
                : t("adminAnalytics.refresh")}
            </span>
          </button>
        </header>

        {/* Filters */}
        <section className="ts-adm-filters">
          <div className="ts-adm-filter-row">
            <div
              className="ts-adm-segmented"
              role="group"
              aria-label={t("adminAnalytics.rangeAria")}
            >
              {PRESETS.map((id) => {
                const labelMap = {
                  today: t("adminAnalytics.presetToday"),
                  "7d": t("adminAnalytics.preset7d"),
                  "30d": t("adminAnalytics.preset30d"),
                  custom: t("adminAnalytics.presetCustom"),
                };
                const active = preset === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    className={`ts-adm-seg-btn${active ? " is-active" : ""}`}
                    onClick={() => {
                      setCustomValidationError("");
                      setPreset(id);
                    }}
                  >
                    {labelMap[id]}
                  </button>
                );
              })}
            </div>

            {preset === "custom" && (
              <form
                className="ts-adm-custom-range"
                onSubmit={handleApplyCustomRange}
              >
                <label className="ts-adm-date-field">
                  <span>{t("adminAnalytics.fromDate")}</span>
                  <input
                    type="date"
                    value={draftFrom}
                    max={draftTo || defaultTo}
                    onChange={(e) => setDraftFrom(e.target.value)}
                    required
                  />
                </label>
                <label className="ts-adm-date-field">
                  <span>{t("adminAnalytics.toDate")}</span>
                  <input
                    type="date"
                    value={draftTo}
                    min={draftFrom}
                    max={defaultTo}
                    onChange={(e) => setDraftTo(e.target.value)}
                    required
                  />
                </label>
                <button type="submit" className="ts-btn ts-btn-accent">
                  {t("adminAnalytics.applyCustom")}
                </button>
              </form>
            )}
          </div>

          {customValidationError && (
            <p className="ts-adm-inline-err" role="alert">
              {customValidationError}
            </p>
          )}

          <div className="ts-adm-platform-bar">
            <span className="ts-adm-filter-label">
              {t("adminAnalytics.platformFilterLabel")}
            </span>
            <div className="ts-adm-platform-pills" role="group">
              <button
                type="button"
                aria-pressed={platform === "all"}
                className={`ts-adm-pill${platform === "all" ? " is-active" : ""}`}
                onClick={() => setPlatform("all")}
              >
                {t("adminAnalytics.platformAll")}
              </button>
              {PLATFORMS_LIST.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={platform === p.id}
                  className={`ts-adm-pill${platform === p.id ? " is-active" : ""}`}
                  onClick={() => setPlatform(p.id)}
                >
                  {p.name}
                </button>
              ))}
            </div>
            <span className="ts-adm-filter-note">
              {t("adminAnalytics.platformFilterNote")}
            </span>
          </div>
        </section>

        {/* Error State */}
        {error && (
          <div className="ts-adm-alert is-error" role="alert">
            <FaExclamationTriangle aria-hidden="true" />
            <div className="ts-adm-alert-body">
              <strong>{t("adminAnalytics.errorTitle")}</strong>
              <p>{error}</p>
            </div>
            <button
              type="button"
              className="ts-btn"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              {t("adminAnalytics.retry")}
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && !summary && (
          <div
            className="ts-adm-skeleton-wrap"
            role="status"
            aria-busy="true"
            aria-label={t("adminAnalytics.refreshing")}
          >
            <div className="ts-adm-kpi-grid">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="ts-adm-kpi-card is-skeleton">
                  <span className="ts-skel-line is-sm" />
                  <span className="ts-skel-line is-lg" />
                  <span className="ts-skel-line is-md" />
                </div>
              ))}
            </div>
            <div className="ts-adm-panel is-skeleton-box" />
          </div>
        )}

        {/* Empty Data Scope Banner */}
        {isEmpty && (
          <div className="ts-adm-empty-banner" role="status">
            <strong>{t("adminAnalytics.emptyTitle")}</strong>
            <p>{t("adminAnalytics.emptyDesc")}</p>
            {summary?.recordingStartedAt && (
              <span className="ts-adm-meta-chip">
                {t("adminAnalytics.recordingSince", {
                  time: recordingTimeFormatted,
                })}
              </span>
            )}
          </div>
        )}

        {/* Real Summary Cards + Chart + Platform Table */}
        {summary && (
          <>
            <section
              className={`ts-adm-kpi-grid${loading ? " is-refreshing" : ""}`}
            >
              <article className="ts-adm-kpi-card">
                <div className="ts-adm-kpi-head">
                  <span>{t("adminAnalytics.kpiPageViews")}</span>
                  <FaEye aria-hidden="true" />
                </div>
                <div className="ts-adm-kpi-value">
                  {formatNumber(totals.pageViews)}
                </div>
                <p className="ts-adm-kpi-hint">
                  {t("adminAnalytics.kpiPageViewsHint")}
                </p>
              </article>

              <article className="ts-adm-kpi-card">
                <div className="ts-adm-kpi-head">
                  <span>{t("adminAnalytics.kpiVisitors")}</span>
                  <FaUsers aria-hidden="true" />
                </div>
                <div className="ts-adm-kpi-value">
                  {formatNumber(totals.uniqueVisitors)}
                </div>
                <p className="ts-adm-kpi-hint">
                  {t("adminAnalytics.kpiVisitorsHint")}
                </p>
              </article>

              <article className="ts-adm-kpi-card">
                <div className="ts-adm-kpi-head">
                  <span>{t("adminAnalytics.kpiClicks")}</span>
                  <FaDownload aria-hidden="true" />
                </div>
                <div className="ts-adm-kpi-value">
                  {formatNumber(totals.downloadClicks)}
                </div>
                <p className="ts-adm-kpi-hint">
                  {t("adminAnalytics.kpiClicksHint")}
                </p>
              </article>

              <article className="ts-adm-kpi-card is-outcome">
                <div className="ts-adm-kpi-head">
                  <span>{t("adminAnalytics.kpiReady")}</span>
                  <FaCheckCircle aria-hidden="true" />
                </div>
                <div className="ts-adm-kpi-value-row">
                  <span className="ts-adm-kpi-value">
                    {formatNumber(totals.filesReady)}
                  </span>
                  <span className="ts-adm-fail-pill">
                    {t("adminAnalytics.kpiFailedTag", {
                      count: formatNumber(totals.downloadFailed),
                    })}
                  </span>
                </div>
                <p className="ts-adm-kpi-hint">
                  {t("adminAnalytics.kpiReadyHint")}
                </p>
              </article>
            </section>

            <AnalyticsTrendChart
              series={summary.series}
              granularity={summary.range?.granularity || "day"}
              t={t}
            />

            <section className="ts-adm-panel">
              <div className="ts-adm-panel-head">
                <div>
                  <h2>{t("adminAnalytics.tableTitle")}</h2>
                  <p className="ts-adm-panel-sub">
                    {t("adminAnalytics.tableSubtitle")}
                  </p>
                </div>
              </div>

              <div className="ts-adm-table-wrap">
                <table className="ts-adm-table">
                  <thead>
                    <tr>
                      <th scope="col">{t("adminAnalytics.colPlatform")}</th>
                      <th scope="col" className="is-num">
                        {t("adminAnalytics.colClicks")}
                      </th>
                      <th scope="col" className="is-num">
                        {t("adminAnalytics.colReady")}
                      </th>
                      <th scope="col" className="is-num">
                        {t("adminAnalytics.colFailed")}
                      </th>
                      <th scope="col" className="is-num">
                        {t("adminAnalytics.colRate")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(summary.byPlatform || []).map((row) => {
                      const meta = platformIcons[row.platform];
                      const Icon = meta?.Icon;
                      const totalOutcomes =
                        (row.filesReady || 0) + (row.failed || 0);
                      const rate =
                        totalOutcomes > 0
                          ? `${Math.round((row.filesReady / totalOutcomes) * 100)}%`
                          : "—";
                      return (
                        <tr key={row.platform}>
                          <td data-label={t("adminAnalytics.colPlatform")}>
                            <span className="ts-adm-plat-cell">
                              {Icon && (
                                <span
                                  className="ts-adm-plat-icon"
                                  style={
                                    meta?.accentHex
                                      ? { background: meta.accentHex }
                                      : undefined
                                  }
                                  aria-hidden="true"
                                >
                                  <Icon />
                                </span>
                              )}
                              <strong>{row.name}</strong>
                            </span>
                          </td>
                          <td
                            className="is-num"
                            data-label={t("adminAnalytics.colClicks")}
                          >
                            {formatNumber(row.clicks)}
                          </td>
                          <td
                            className="is-num is-ok"
                            data-label={t("adminAnalytics.colReady")}
                          >
                            {formatNumber(row.filesReady)}
                          </td>
                          <td
                            className="is-num is-err"
                            data-label={t("adminAnalytics.colFailed")}
                          >
                            {formatNumber(row.failed)}
                          </td>
                          <td
                            className="is-num"
                            data-label={t("adminAnalytics.colRate")}
                          >
                            {rate}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
