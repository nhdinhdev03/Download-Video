import {
  FaArrowRight,
  FaCheck,
  FaClock,
  FaCut,
  FaDownload,
  FaExclamationCircle,
  FaEye,
  FaFacebook,
  FaHdd,
  FaInstagram,
  FaMusic,
  FaPaste,
  FaRedo,
  FaRegCopy,
  FaSpinner,
  FaStopCircle,
  FaTiktok,
  FaTimes,
  FaUser,
} from "react-icons/fa";
import { Link, NavLink } from "react-router-dom";
import { formatDuration, formatFileSize } from "../../utils/validateUrl";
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
  {
    id: "capcut",
    label: "CapCut",
    to: "/download/capcut",
    Icon: FaCut,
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
  quality = "best",
  onQualityChange,
  inputRef,
  busy,
  phase,
  stageLabel,
  progress,
  speed,
  eta,
  error,
  notice,
  result,
  preview,
  copied,
  onUrlChange,
  onPaste,
  onClear,
  onDownload,
  onCancelDownload,
  onPreview,
  onReset,
  onCopy,
}) {
  const isDownloading = phase === "download";
  const isPreviewing = phase === "preview";
  const roundedProgress =
    progress !== null && Number.isFinite(progress)
      ? Math.max(0, Math.min(100, Math.round(progress)))
      : null;

  const highFps = preview?.fps && preview.fps >= 50 ? preview.fps : null;
  const qualityOptions = [
    {
      id: "best",
      label: highFps ? `Tốt nhất · ${highFps}fps` : "Tốt nhất",
    },
  ];
  if (preview?.qualities?.length) {
    for (const h of preview.qualities) {
      if ([2160, 1440, 1080, 720, 480, 360].includes(h)) {
        qualityOptions.push({
          id: `${h}p`,
          label: highFps && h >= 720 ? `${h}p${highFps}` : `${h}p`,
        });
      }
    }
  }
  if (!preview || preview.audioAvailable) {
    qualityOptions.push({ id: "mp3", label: "MP3", isAudio: true });
  }

  const durationStr = formatDuration(preview?.duration);
  const sizeStr = formatFileSize(preview?.filesize);
  const resultSizeStr = formatFileSize(result?.size);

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

          {/* Quality Selector */}
          {onQualityChange && (
            <div className="ts-dl-quality">
              <span className="ts-dl-quality-label">Chất lượng:</span>
              <div
                className="ts-tabs ts-dl-quality-tabs"
                role="radiogroup"
                aria-label="Chọn chất lượng tải"
              >
                {qualityOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={quality === opt.id}
                    className={
                      "ts-tab" + (quality === opt.id ? " is-active" : "")
                    }
                    disabled={isDownloading}
                    onClick={() => onQualityChange(opt.id)}
                  >
                    {opt.isAudio && <FaMusic size={11} aria-hidden="true" />}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="ts-dl-actions">
            <button
              type="button"
              className="ts-btn ts-btn-lg ts-btn-accent"
              disabled={busy}
              onClick={() => onDownload()}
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

            {isDownloading && onCancelDownload && (
              <button
                type="button"
                className="ts-btn ts-btn-lg ts-btn-ghost"
                onClick={onCancelDownload}
              >
                <FaStopCircle size={14} aria-hidden="true" />
                <span>Hủy</span>
              </button>
            )}

            {!isDownloading && (preview || result) && (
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
              <span>{stageLabel || "Đang chuẩn bị tệp video…"}</span>
              <strong>
                {roundedProgress !== null && roundedProgress > 0
                  ? `${roundedProgress}%`
                  : "Đang kết nối"}
              </strong>
            </div>
            <div className="ts-dl-bar">
              <span
                className={
                  roundedProgress === null || roundedProgress === 0
                    ? "is-indeterminate"
                    : ""
                }
                style={
                  roundedProgress !== null && roundedProgress > 0
                    ? { width: `${roundedProgress}%` }
                    : undefined
                }
              />
            </div>
            {(speed || eta) && (
              <div className="ts-dl-progress-meta">
                {speed && <span>Tốc độ: {speed}</span>}
                {eta && <span>Còn lại: {eta}</span>}
              </div>
            )}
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
              rel="noreferrer"
            >
              <FaDownload aria-hidden="true" />
              <span>
                Lưu tệp về máy{resultSizeStr ? ` (${resultSizeStr})` : ""} ↗
              </span>
            </a>
          </div>
        )}
      </section>

      {/* Rich VideoInfo Preview Card */}
      {preview && (
        <section
          className="ts-surface ts-dl-preview ts-fade-up"
          aria-label="Bản xem trước video"
        >
          <div className="ts-dl-preview-grid">
            {preview.image && (
              <div className="ts-dl-thumb-wrap">
                <img
                  src={preview.image}
                  alt={preview.title || `Video ${platformName}`}
                  onError={(e) => {
                    e.currentTarget.parentElement.hidden = true;
                  }}
                />
                {durationStr && (
                  <span className="ts-dl-duration">{durationStr}</span>
                )}
              </div>
            )}

            <div className="ts-dl-preview-info">
              <span className="ts-eyebrow">Bản xem trước · {platformName}</span>
              <h2>{preview.title || `Video ${platformName}`}</h2>

              <div className="ts-dl-meta-chips">
                {preview.uploader && (
                  <span className="ts-chip">
                    <FaUser size={10} aria-hidden="true" />
                    {preview.uploader}
                  </span>
                )}
                {preview.height && (
                  <span className="ts-chip ts-chip-accent">
                    {preview.height}p
                  </span>
                )}
                {preview.fps && (
                  <span
                    className={
                      "ts-chip" + (preview.fps >= 50 ? " ts-chip-accent" : "")
                    }
                  >
                    {preview.fps}fps
                  </span>
                )}
                {durationStr && (
                  <span className="ts-chip">
                    <FaClock size={10} aria-hidden="true" />
                    {durationStr}
                  </span>
                )}
                {sizeStr && (
                  <span className="ts-chip">
                    <FaHdd size={10} aria-hidden="true" />~{sizeStr}
                  </span>
                )}
              </div>

              <div className="ts-dl-preview-actions">
                <button
                  type="button"
                  className="ts-btn ts-btn-accent"
                  disabled={busy}
                  onClick={() => onDownload()}
                >
                  <FaDownload size={13} aria-hidden="true" />
                  <span>
                    Tải{" "}
                    {quality === "best"
                      ? "chất lượng cao nhất"
                      : quality.toUpperCase()}
                  </span>
                </button>
                {onCopy && (
                  <button
                    type="button"
                    className="ts-btn ts-btn-ghost"
                    onClick={onCopy}
                  >
                    {copied ? (
                      <FaCheck size={13} aria-hidden="true" />
                    ) : (
                      <FaRegCopy size={13} aria-hidden="true" />
                    )}
                    <span>{copied ? "Đã sao chép" : "Sao chép link"}</span>
                  </button>
                )}
              </div>
            </div>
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
