import { useEffect, useRef, useState } from "react";
import {
  FaCheck,
  FaClock,
  FaHistory,
  FaRedo,
  FaRegCopy,
  FaTrashAlt,
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { PLATFORM_MAP } from "../../config/platforms";
import { useRecentDownloads } from "../../hooks/useRecentDownloads";
import { useI18n } from "../../i18n/I18nContext";
import {
  formatShortUrl,
  MAX_RECENT_ITEMS,
} from "../../utils/recentHistory";
import { PLATFORM_LABELS } from "../../utils/validateUrl";
import "./RecentDownloads.scss";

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

export default function RecentDownloads({ onRedownload, className = "" }) {
  const navigate = useNavigate();
  const { lang, t } = useI18n();
  const { items, removeItem, clearAll } = useRecentDownloads();
  const [copiedUrl, setCopiedUrl] = useState("");
  const [copyErrorUrl, setCopyErrorUrl] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (items.length === 0 && confirmClear) {
      setConfirmClear(false);
    }
  }, [items.length, confirmClear]);

  async function handleCopy(url) {
    try {
      await navigator.clipboard.writeText(url);
      setCopyErrorUrl("");
      setCopiedUrl(url);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedUrl("");
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      setCopiedUrl("");
      setCopyErrorUrl(url);
    }
  }

  function handleRedownloadClick(item) {
    if (onRedownload) {
      onRedownload(item);
      return;
    }
    navigate(`/download/${item.platform}`, {
      state: { autoDownloadUrl: item.url, nonce: Date.now() },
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
              <FaHistory size={13} />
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

      {items.length === 0 ? (
        <div className="ts-recent-empty">
          <FaClock size={14} aria-hidden="true" />
          <span>{t("recent.empty")}</span>
        </div>
      ) : (
        <ul className="ts-recent-list">
          {items.map((item) => {
            const meta = PLATFORM_MAP[item.platform];
            const PlatformIcon = meta?.Icon;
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
                  <span
                    className={`ts-dl-badge ts-dl-badge-${item.platform} ts-recent-badge`}
                    aria-hidden="true"
                  >
                    {PlatformIcon ? <PlatformIcon /> : null}
                  </span>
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
                      {isCopied ? t("recent.copied") : t("recent.copyLink")}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ts-btn ts-btn-ghost ts-recent-btn ts-recent-del"
                    aria-label={t("recent.deleteAria", { label: displayLabel })}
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
      )}
    </section>
  );
}
