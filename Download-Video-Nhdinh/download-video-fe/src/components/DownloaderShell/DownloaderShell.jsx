import { useEffect, useState } from "react";
import {
  FaArrowRight,
  FaCheck,
  FaClock,
  FaDownload,
  FaExclamationCircle,
  FaEye,
  FaFileVideo,
  FaHdd,
  FaMusic,
  FaPaste,
  FaRedo,
  FaRegCopy,
  FaSpinner,
  FaStopCircle,
  FaSyncAlt,
  FaTimes,
  FaUser,
} from "react-icons/fa";
import { Link, NavLink } from "react-router-dom";
import { PLATFORMS_LIST } from "../../config/platforms";
import { formatDuration, formatFileSize } from "../../utils/validateUrl";
import "./DownloaderShell.scss";

function getPipelineStepIndex(stage) {
  switch (stage) {
    case "queued":
    case "fetching":
      return 0;
    case "downloading":
      return 1;
    case "cleaning":
    case "processing":
    case "transcoding":
      return 2;
    case "done":
      return 3;
    default:
      return 0;
  }
}

export default function DownloaderShell({
  platformId,
  platformName,
  icon: Icon,
  title,
  subtitle,
  placeholder,
  tip,
  serverHealth,
  url,
  quality = "best",
  onQualityChange,
  inputRef,
  busy,
  phase,
  stage = "",
  stageLabel,
  progress,
  speed,
  eta,
  error,
  wrongPlatform,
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
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
  }, [preview?.image]);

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
  const showThumb = Boolean(preview?.image) && !thumbFailed;

  const pipelineSteps = [
    "Kết nối",
    "Tải xuống",
    platformId === "capcut" ? "Xóa logo" : "Xử lý",
    "Hoàn tất",
  ];
  const activeStepIdx = getPipelineStepIndex(stage);

  const healthStatus = serverHealth?.status || "online";
  const hwEncoder = serverHealth?.info?.h264Encoder;
  const isGpuEncoder =
    hwEncoder && hwEncoder !== "libx264" && hwEncoder !== "unknown";

  return (
    <div
      className="ts-wrap-narrow ts-dl-page ts-fade-up"
      data-platform={platformId}
    >
      <div className="ts-dl-aura" aria-hidden="true" />

      {/* Platform Switcher Tabs */}
      <div className="ts-dl-switcher">
        <nav className="ts-tabs" aria-label="Chuyển đổi nền tảng">
          {PLATFORMS_LIST.map(({ id, name, route, Icon: TabIcon }) => (
            <NavLink
              key={id}
              to={route}
              className={({ isActive }) =>
                "ts-tab" + (isActive ? " is-active" : "")
              }
            >
              <TabIcon size={13} aria-hidden="true" />
              <span>{name}</span>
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
          {healthStatus === "online" && (
            <span className="ts-chip ts-chip-success ts-dl-status-chip">
              <span className="ts-status-dot is-online" aria-hidden="true" />
              Sẵn sàng{isGpuEncoder ? " · GPU H.264" : ""}
            </span>
          )}
          {healthStatus === "checking" && (
            <span className="ts-chip ts-dl-status-chip">Đang kiểm tra…</span>
          )}
          {healthStatus === "degraded" && (
            <span className="ts-chip ts-chip-warn ts-dl-status-chip">
              <span className="ts-status-dot is-warn" aria-hidden="true" />
              Thiếu yt-dlp
            </span>
          )}
          {healthStatus === "offline" && (
            <span className="ts-chip ts-chip-error ts-dl-status-chip">
              <span className="ts-status-dot is-offline" aria-hidden="true" />
              Máy chủ ngoại tuyến
            </span>
          )}
        </div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </header>

      {/* Main Input Card */}
      <section className="ts-surface ts-dl-card" aria-label={title}>
        {(healthStatus === "offline" || healthStatus === "degraded") &&
          serverHealth?.retry && (
            <div className="ts-dl-health-banner" role="status">
              <span>
                {healthStatus === "degraded"
                  ? "Backend đang chạy nhưng chưa tìm thấy yt-dlp."
                  : "Chưa kết nối được tới backend (cổng 8081). Hãy khởi chạy máy chủ rồi thử lại."}
              </span>
              <button
                type="button"
                className="ts-dl-retry-btn"
                onClick={serverHealth.retry}
              >
                <FaSyncAlt size={11} aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          )}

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

          <div
            className={"ts-dl-input-wrap" + (error ? " is-invalid" : "")}
          >
            <input
              id="ts-dl-url"
              ref={inputRef}
              type="url"
              value={url}
              readOnly={isDownloading}
              aria-invalid={Boolean(error)}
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

        {/* Realtime Progress Bar & Pipeline Stepper */}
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
            <div
              className="ts-dl-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={roundedProgress ?? 0}
              aria-label={stageLabel || "Tiến trình tải video"}
            >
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
            <ol className="ts-dl-steps" aria-label="Các bước xử lý">
              {pipelineSteps.map((label, idx) => (
                <li
                  key={label}
                  className={
                    idx < activeStepIdx
                      ? "is-done"
                      : idx === activeStepIdx
                      ? "is-active"
                      : ""
                  }
                >
                  <span className="ts-dl-step-dot" aria-hidden="true" />
                  <span>{label}</span>
                </li>
              ))}
            </ol>
            {(speed || eta) && (
              <div className="ts-dl-progress-meta">
                {speed && <span>Tốc độ: {speed}</span>}
                {eta && <span>Còn lại: {eta}</span>}
              </div>
            )}
          </div>
        )}

        {/* Error Alert (with optional 1-click cross-platform switch) */}
        {error && (
          <div className="ts-dl-alert ts-dl-alert-error" role="alert">
            <FaExclamationCircle aria-hidden="true" />
            <div className="ts-dl-alert-body">
              <span>{error}</span>
              {wrongPlatform && (
                <Link
                  to={wrongPlatform.route}
                  className="ts-dl-switch-btn"
                >
                  <span>Chuyển sang trình tải {wrongPlatform.name}</span>
                  <FaArrowRight size={11} aria-hidden="true" />
                </Link>
              )}
            </div>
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

        {/* Ready File Download Card */}
        {result && (
          <div className="ts-dl-result">
            <div className="ts-dl-result-info">
              <span className="ts-dl-result-icon" aria-hidden="true">
                <FaFileVideo />
              </span>
              <div className="ts-dl-result-text">
                <strong title={result.file}>{result.file}</strong>
                <span>
                  Tệp đã sẵn sàng{resultSizeStr ? ` · ${resultSizeStr}` : ""}
                </span>
              </div>
            </div>
            <div className="ts-dl-result-actions">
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
              <button
                type="button"
                className="ts-btn ts-btn-ghost"
                onClick={onReset}
              >
                <FaRedo size={12} aria-hidden="true" />
                <span>Tải video khác</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Preview Loading Skeleton */}
      {isPreviewing && !preview && (
        <section
          className="ts-surface ts-dl-preview ts-dl-skeleton"
          aria-label="Đang tải bản xem trước"
          aria-busy="true"
        >
          <div className="ts-dl-preview-grid">
            <div className="ts-skel-box ts-skel-thumb" />
            <div className="ts-skel-info">
              <div className="ts-skel-box ts-skel-eyebrow" />
              <div className="ts-skel-box ts-skel-title" />
              <div className="ts-skel-box ts-skel-title short" />
              <div className="ts-skel-chips">
                <div className="ts-skel-box ts-skel-chip" />
                <div className="ts-skel-box ts-skel-chip" />
                <div className="ts-skel-box ts-skel-chip" />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Rich VideoInfo Preview Card */}
      {preview && (
        <section
          className="ts-surface ts-dl-preview ts-fade-up"
          aria-label="Bản xem trước video"
        >
          <div
            className={
              "ts-dl-preview-grid" + (!showThumb ? " is-no-thumb" : "")
            }
          >
            {showThumb && (
              <div className="ts-dl-thumb-wrap">
                <img
                  src={preview.image}
                  alt={preview.title || `Video ${platformName}`}
                  onError={() => setThumbFailed(true)}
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
