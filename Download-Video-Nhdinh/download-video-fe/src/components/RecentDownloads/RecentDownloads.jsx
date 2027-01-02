import { memo, useEffect, useMemo, useState } from "react";
import {
  FaCheck,
  FaRedo,
  FaRegCopy,
  FaSearch,
  FaTimes,
  FaTrashAlt,
  FaUndo,
} from "react-icons/fa";
import { LuHistory, LuListVideo } from "react-icons/lu";
import { useNavigate } from "react-router-dom";
import { PLATFORM_NAV_ITEMS, PLATFORM_NAV_MAP } from "../../config/navigation";
import { useClipboardCopy } from "../../hooks/useClipboardCopy";
import { useRecentDownloads } from "../../hooks/useRecentDownloads";
import { useI18n } from "../../i18n/I18nContext";
import { API_BASE } from "../../utils/api";
import {
  formatShortUrl,
  groupRecentByDate,
  MAX_RECENT_ITEMS,
} from "../../utils/recentHistory";
import { PLATFORM_LABELS } from "../../utils/validateUrl";
import "./RecentDownloads.scss";

const GROUP_LABEL_KEYS = {
  today: "recent.groupToday",
  yesterday: "recent.groupYesterday",
  last7Days: "recent.groupLast7Days",
  earlier: "recent.groupEarlier",
};

function resolveThumbnailSrc(rawThumb) {
  if (!rawThumb) return "";
  if (rawThumb.startsWith("/api/thumbnail?url=")) return API_BASE + rawThumb.slice(4);
  if (/^https?:\/\//i.test(rawThumb)) {
    return `${API_BASE}/thumbnail?url=${encodeURIComponent(rawThumb)}`;
  }
  return "";
}

function formatReadyTime(timestamp, lang, t) {
  if (!timestamp || !Number.isFinite(timestamp)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) {
    return t("recent.justNow");
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return t("recent.minutesAgo", { count: diffMin });
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return t("recent.hoursAgo", { count: diffHr });
  }
  try {
    return new Intl.DateTimeFormat(lang || "vi", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}

function RecentThumb({ item, displayLabel }) {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = PLATFORM_NAV_MAP[item.platform];
  const PlatformIcon = meta?.Icon;
  const thumbSrc = resolveThumbnailSrc(item.thumbnail);

  useEffect(() => {
    setImgFailed(false);
  }, [thumbSrc]);

  if (thumbSrc && !imgFailed) {
    return (
      <span className="ts-recent-thumb">
        <img
          src={thumbSrc}
          alt={displayLabel}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
        <span
          className={`ts-recent-thumb-dot ts-dl-badge-${item.platform}`}
          aria-hidden="true"
        >
          {PlatformIcon ? <PlatformIcon size={9} /> : null}
        </span>
      </span>
    );
  }

  return (
    <span
      className={`ts-dl-badge ts-dl-badge-${item.platform} ts-recent-badge`}
      aria-hidden="true"
    >
      {PlatformIcon ? <PlatformIcon /> : null}
    </span>
  );
}

function RecentDownloads({ onRedownload, className = "" }) {
  const navigate = useNavigate();
  const { lang, t } = useI18n();
  const {
    items,
    undoState,
    removeItem,
    clearAll,
    undoLastRemoval,
    dismissUndo,
  } = useRecentDownloads();
  const { copiedKey: copiedUrl, errorKey: copyErrorUrl, copy } =
    useClipboardCopy();
  const [confirmClear, setConfirmClear] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [platformFilter, setPlatformFilter] = useState("all");

  useEffect(() => {
    if (items.length === 0 && confirmClear) {
      setConfirmClear(false);
    }
  }, [items.length, confirmClear]);

  // Available platform filter pills based on real stored items
  const platformCounts = useMemo(() => {
    const counts = new Map();
    for (const item of items) {
      counts.set(item.platform, (counts.get(item.platform) || 0) + 1);
    }
    return PLATFORM_NAV_ITEMS.filter((p) => counts.has(p.id)).map((p) => ({
      ...p,
      count: counts.get(p.id),
    }));
  }, [items]);

  // Reset platform filter if that platform no longer has any entries
  useEffect(() => {
    if (
      platformFilter !== "all" &&
      !platformCounts.some((p) => p.id === platformFilter)
    ) {
      setPlatformFilter("all");
    }
  }, [platformFilter, platformCounts]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (platformFilter !== "all" && item.platform !== platformFilter) {
        return false;
      }
      if (!q) return true;
      const label = (PLATFORM_LABELS[item.platform] || item.platform).toLowerCase();
      return (
        (item.title || "").toLowerCase().includes(q) ||
        (item.url || "").toLowerCase().includes(q) ||
        label.includes(q)
      );
    });
  }, [items, searchQuery, platformFilter]);

  const groupedItems = useMemo(
    () => groupRecentByDate(filteredItems),
    [filteredItems]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 || platformFilter !== "all";

  function handleCopy(url) {
    copy(url, url);
  }

  function handleRedownloadClick(item) {
    if (onRedownload) {
      onRedownload(item);
      return;
    }
    navigate(`/download/${item.platform}?url=${encodeURIComponent(item.url)}`, {
      state: { recentUrl: item.url, nonce: Date.now() },
    });
  }

  return (
    <section
      className={"ts-surface ts-recent" + (className ? ` ${className}` : "")}
      aria-labelledby="ts-recent-heading"
    >
      <div className="ts-recent-head">
        <div className="ts-recent-title-group">
          <div className="ts-recent-title-row">
            <span className="ts-recent-icon" aria-hidden="true">
              <LuHistory size={22} />
            </span>
            <h2 id="ts-recent-heading">{t("recent.title")}</h2>
            {items.length > 0 && (
              <span className="ts-chip">
                {t("recent.countLabel", {
                  count: items.length,
                  max: MAX_RECENT_ITEMS,
                })}
              </span>
            )}
          </div>
          <p className="ts-recent-sub">{t("recent.subtitle")}</p>
        </div>

        {items.length > 0 && !confirmClear && (
          <button
            type="button"
            className="ts-btn ts-btn-ghost ts-recent-clear-btn"
            onClick={() => setConfirmClear(true)}
          >
            <FaTrashAlt size={12} aria-hidden="true" />
            <span>{t("recent.clearAll")}</span>
          </button>
        )}
      </div>

      {/* Undo banner after single delete or Clear All */}
      {undoState && (
        <div
          className="ts-recent-undo"
          role="region"
          aria-live="polite"
          aria-label={t("recent.undo")}
        >
          <span>
            {undoState.kind === "all"
              ? t("recent.deletedAll", { count: undoState.count })
              : t("recent.deletedOne")}
          </span>
          <div className="ts-recent-undo-actions">
            <button
              type="button"
              className="ts-btn ts-btn-accent ts-recent-undo-btn"
              onClick={undoLastRemoval}
            >
              <FaUndo size={11} aria-hidden="true" />
              <span>{t("recent.undo")}</span>
            </button>
            <button
              type="button"
              className="ts-recent-undo-dismiss"
              onClick={dismissUndo}
              aria-label={t("recent.confirmClearCancel")}
            >
              <FaTimes size={12} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {confirmClear && items.length > 0 && (
        <div
          className="ts-recent-confirm"
          role="alertdialog"
          aria-label={t("recent.clearAll")}
        >
          <span>{t("recent.confirmClearText")}</span>
          <div className="ts-recent-confirm-actions">
            <button
              type="button"
              className="ts-btn ts-recent-danger-btn"
              onClick={() => {
                clearAll();
                setConfirmClear(false);
              }}
            >
              {t("recent.confirmClearYes")}
            </button>
            <button
              type="button"
              className="ts-btn ts-btn-light"
              onClick={() => setConfirmClear(false)}
            >
              {t("recent.confirmClearCancel")}
            </button>
          </div>
        </div>
      )}

      {/* Search & Platform Filter Bar (shown when history has items) */}
      {items.length > 0 && (
        <div className="ts-recent-toolbar">
          <div className="ts-recent-search">
            <FaSearch
              size={12}
              className="ts-recent-search-icon"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("recent.searchPlaceholder")}
              aria-label={t("recent.searchPlaceholder")}
              autoComplete="off"
              spellCheck={false}
            />
            {searchQuery && (
              <button
                type="button"
                className="ts-recent-search-clear"
                onClick={() => setSearchQuery("")}
                aria-label={t("recent.delete")}
              >
                <FaTimes size={11} aria-hidden="true" />
              </button>
            )}
          </div>

          {platformCounts.length > 0 && (
            <div
              className="ts-recent-filters"
              role="group"
              aria-label={t("nav.platforms")}
            >
              <button
                type="button"
                className={
                  "ts-recent-filter-pill" +
                  (platformFilter === "all" ? " is-active" : "")
                }
                aria-pressed={platformFilter === "all"}
                onClick={() => setPlatformFilter("all")}
              >
                <span>{t("recent.filterAll")}</span>
                <span className="ts-recent-filter-count">{items.length}</span>
              </button>
              {platformCounts.map((p) => {
                const Icon = p.Icon;
                const active = platformFilter === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={
                      "ts-recent-filter-pill" + (active ? " is-active" : "")
                    }
                    aria-pressed={active}
                    onClick={() =>
                      setPlatformFilter(active ? "all" : p.id)
                    }
                  >
                    <Icon size={11} aria-hidden="true" />
                    <span>{p.name}</span>
                    <span className="ts-recent-filter-count">{p.count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <div className="ts-recent-empty">
          <div className="ts-recent-empty-row">
            <span className="history-empty-icon" aria-hidden="true"><LuListVideo size={32} /></span>
            <strong>{t("recent.empty")}</strong>
          </div>
          <p className="ts-recent-empty-hint">{t("recent.emptyHint")}</p>
        </div>
      ) : groupedItems.length === 0 ? (
        <div className="ts-recent-empty is-filtered">
          <div className="ts-recent-empty-row">
            <FaSearch size={13} aria-hidden="true" />
            <span>{t("recent.noMatches")}</span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              className="ts-btn ts-btn-light ts-recent-reset-btn"
              onClick={() => {
                setSearchQuery("");
                setPlatformFilter("all");
              }}
            >
              {t("recent.clearFilters")}
            </button>
          )}
        </div>
      ) : (
        <div className="ts-recent-groups">
          {groupedItems.map((group) => (
            <div key={group.id} className="ts-recent-group">
              <h3 className="ts-recent-group-title">
                {t(GROUP_LABEL_KEYS[group.id] || "recent.groupEarlier")}
              </h3>
              <ul className="ts-recent-list">
                {group.items.map((item) => {
                  const platformLabel =
                    PLATFORM_LABELS[item.platform] || item.platform;
                  const hasTitle = Boolean(item.title);
                  const displayLabel = hasTitle
                    ? item.title
                    : formatShortUrl(item.url);
                  const isCopied = copiedUrl === item.url;
                  const hasCopyErr = copyErrorUrl === item.url;

                  return (
                    <li key={item.url} className="ts-recent-item">
                      <div className="ts-recent-main">
                        <RecentThumb
                          item={item}
                          displayLabel={displayLabel}
                        />
                        <div className="ts-recent-meta">
                          <div className="ts-recent-top-meta">
                            <span className="ts-chip">{platformLabel}</span>
                            <time
                              className="ts-recent-time"
                              dateTime={new Date(item.readyAt).toISOString()}
                            >
                              {formatReadyTime(item.readyAt, lang, t)}
                            </time>
                          </div>
                          <p
                            className={
                              "ts-recent-label" + (!hasTitle ? " is-url" : "")
                            }
                            title={item.url}
                          >
                            {displayLabel}
                          </p>
                          {hasCopyErr && (
                            <p className="ts-recent-copy-err" role="alert">
                              {t("recent.copyError")}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="ts-recent-actions">
                        <button
                          type="button"
                          className="ts-btn ts-btn-light ts-recent-btn"
                          onClick={() => handleRedownloadClick(item)}
                        >
                          <FaRedo size={11} aria-hidden="true" />
                          <span>{t("recent.redownload")}</span>
                        </button>
                        <button
                          type="button"
                          className={
                            "ts-btn ts-btn-ghost ts-recent-btn" +
                            (isCopied ? " is-copied" : "")
                          }
                          onClick={() => handleCopy(item.url)}
                        >
                          {isCopied ? (
                            <FaCheck size={11} aria-hidden="true" />
                          ) : (
                            <FaRegCopy size={11} aria-hidden="true" />
                          )}
                          <span>
                            {isCopied
                              ? t("recent.copied")
                              : t("recent.copyLink")}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="ts-btn ts-btn-ghost ts-recent-btn ts-recent-del"
                          aria-label={t("recent.deleteAria", {
                            label: displayLabel,
                          })}
                          onClick={() => removeItem(item.url)}
                        >
                          <FaTrashAlt size={11} aria-hidden="true" />
                          <span>{t("recent.delete")}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default memo(RecentDownloads);
