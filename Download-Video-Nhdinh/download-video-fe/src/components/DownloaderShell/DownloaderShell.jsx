import {
  FaArrowRight,
  FaCheck,
  FaDownload,
  FaExclamationCircle,
  FaEye,
  FaFacebook,
  FaInstagram,
  FaPaste,
  FaRedo,
  FaRegCopy,
  FaSpinner,
  FaTiktok,
  FaTimes,
} from "react-icons/fa";
import { Link, NavLink } from "react-router-dom";
import "./DownloaderShell.scss";

const PLATFORM_TABS = [
  { id: "tiktok", label: "TikTok", to: "/download/tiktok", Icon: FaTiktok },
  {
    id: "facebook",
    label: "Facebook",
    to: "/download/facebook",
    Icon: FaFacebook,
  },
  {
    id: "instagram",
    label: "Instagram",
    to: "/download/instagram",
    Icon: FaInstagram,
  },
];

export default function DownloaderShell({
  platformId,
  platformName,
  icon: Icon,
  title,
  subtitle,
  placeholder,
  tip,
  url,
  inputRef,
  busy,
  phase,
  progress,
  error,
  notice,
  result,
  preview,
  copied,
  onUrlChange,
  onPaste,
  onClear,
  onDownload,
  onPreview,
  onReset,
  onCopy,
  onVideoError,
}) {
  const isDownloading = phase === "download";
  const isPreviewing = phase === "preview";
  const roundedProgress =
    progress !== null && Number.isFinite(progress)
      ? Math.max(0, Math.min(100, Math.round(progress)))
      : null;

  return (
    <div
      className="ts-wrap-narrow ts-dl-page ts-fade-up"
      data-platform={platformId}
    >
      <div className="ts-dl-aura" aria-hidden="true" />
      {/* Platform Switcher Tabs */}
      <div className="ts-dl-switcher">
        <nav className="ts-tabs" aria-label="Chuyển đổi nền tảng">
          {PLATFORM_TABS.map(({ id, label, to, Icon: TabIcon }) => (
            <NavLink
              key={id}
              to={to}
              className={({ isActive }) =>
                "ts-tab" + (isActive ? " is-active" : "")
              }
            >
              <TabIcon size={13} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Editorial Header */}
      <header className="ts-dl-head">
        <div className="ts-dl-title-row">
          <span className={`ts-dl-badge ts-dl-badge-${platformId}`}>
            <Icon />
          </span>
          <span className="ts-chip ts-chip-success">Sẵn sàng</span>
        </div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </header>

      {/* Main Input Card */}
      <section className="ts-surface ts-dl-card" aria-label={title}>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) onPreview();
          }}
        >
          <label htmlFor="ts-dl-url" className="ts-dl-label">
            Liên kết video {platformName}
          </label>

          <div className="ts-dl-input-wrap">
            <input
              id="ts-dl-url"
              ref={inputRef}
              type="url"
              value={url}
              readOnly={isDownloading}
              onChange={(event) => onUrlChange(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder={placeholder}
            />
            {url && !isDownloading && (
              <button
                type="button"
                className="ts-dl-clear"
                onClick={onClear}
                aria-label="Xóa liên kết"
                title="Xóa liên kết"
              >
                <FaTimes size={13} />
              </button>
            )}
            <button
              type="button"
              className="ts-dl-paste"
              onClick={onPaste}
              disabled={busy}
            >
              <FaPaste size={13} aria-hidden="true" />
              <span>Dán</span>
            </button>
          </div>

          <div className="ts-dl-actions">
            <button
              type="button"
              className="ts-btn ts-btn-lg ts-btn-ember"
              disabled={busy}
              onClick={onDownload}
            >
              {isDownloading ? (
                <FaSpinner className="ts-spin" aria-hidden="true" />
              ) : (
                <FaDownload aria-hidden="true" />
              )}
              <span>{isDownloading ? "Đang xử lý…" : "Tải video"}</span>
            </button>

            <button
              type="submit"
              className="ts-btn ts-btn-lg ts-btn-dark"
              disabled={busy}
            >
              {isPreviewing ? (
                <FaSpinner className="ts-spin" aria-hidden="true" />
              ) : (
                <FaEye aria-hidden="true" />
              )}
              <span>{isPreviewing ? "Đang xem trước…" : "Xem trước"}</span>
            </button>

            {(preview || result) && (
              <button
                type="button"
                className="ts-btn ts-btn-lg ts-btn-ghost"
                disabled={busy}
                onClick={onReset}
              >
                <FaRedo size={13} aria-hidden="true" />
                <span>Video khác</span>
              </button>
            )}
          </div>
        </form>

        {/* Realtime Progress Bar */}
        {isDownloading && (
          <div className="ts-dl-progress" role="status" aria-live="polite">
            <div className="ts-dl-progress-head">
              <span>Đang chuẩn bị tệp video…</span>
              <strong>
                {roundedProgress !== null ? `${roundedProgress}%` : "Đang kết nối"}
              </strong>
            </div>
            <div className="ts-dl-bar">
              <span
                className={roundedProgress === null ? "is-indeterminate" : ""}
                style={
                  roundedProgress !== null
                    ? { width: `${roundedProgress}%` }
                    : undefined
                }
              />
            </div>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="ts-dl-alert ts-dl-alert-error" role="alert">
            <FaExclamationCircle aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Success / Status Notice */}
        <div role="status" aria-live="polite">
          {notice && (
            <div className="ts-dl-alert ts-dl-alert-success">
              <FaCheck aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}
        </div>

        {/* Ready File Download Link */}
        {result && (
          <div className="ts-dl-result">
            <a
              className="ts-btn ts-btn-dark"
              href={result.href}
              download={result.file || undefined}
              target="_blank"
              rel="noreferrer"
            >
              <FaDownload aria-hidden="true" />
              <span>{result.file ? "Lưu tệp về máy" : "Mở video gốc"} ↗</span>
            </a>
          </div>
        )}
      </section>

      {/* Preview Card */}
      {preview && (
        <section
          className="ts-surface ts-dl-preview ts-fade-up"
          aria-label="Bản xem trước video"
        >
          <div className="ts-dl-preview-head">
            <div>
              <span className="ts-eyebrow">Bản xem trước</span>
              <h2>{preview.title || `Video ${platformName}`}</h2>
            </div>
            {onCopy && (
              <button
                type="button"
                className="ts-btn ts-btn-ghost"
                onClick={onCopy}
              >
                {copied ? <FaCheck aria-hidden="true" /> : <FaRegCopy aria-hidden="true" />}
                <span>{copied ? "Đã sao chép" : "Sao chép link"}</span>
              </button>
            )}
          </div>

          <div className="ts-dl-media-frame">
            {preview.embed ? (
              <iframe
                title={`Video ${platformName}`}
                src={preview.embed}
                allowFullScreen
              />
            ) : preview.video ? (
              <video
                src={preview.video}
                controls
                playsInline
                preload="metadata"
                onError={onVideoError}
              />
            ) : preview.image ? (
              <img
                src={preview.image}
                alt={`Hình thu nhỏ video ${platformName}`}
                onError={(e) => {
                  e.currentTarget.hidden = true;
                }}
              />
            ) : (
              <p className="ts-dl-no-media">
                Video này chưa có hình xem trước. Bạn vẫn có thể bấm Tải video.
              </p>
            )}
          </div>
        </section>
      )}

      {/* Helpful Tip Footer */}
      <aside className="ts-dl-tip">
        <p>
          <strong>Mẹo nhanh:</strong> {tip}
        </p>
        <Link to="/guide" className="ts-dl-tip-link">
          Xem hướng dẫn chi tiết <FaArrowRight size={11} aria-hidden="true" />
        </Link>
      </aside>
    </div>
  );
}
