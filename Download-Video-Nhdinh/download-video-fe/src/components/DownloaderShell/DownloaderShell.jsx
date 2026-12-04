import { useEffect, useRef, useState } from "react";
import {
  FaArrowRight,
  FaCheck,
  FaCheckCircle,
  FaClock,
  FaDownload,
  FaExclamationCircle,
  FaEye,
  FaFileVideo,
  FaHdd,
  FaLink,
  FaMusic,
  FaPaste,
  FaRedo,
  FaRegCopy,
  FaSlidersH,
  FaSpinner,
  FaStopCircle,
  FaSyncAlt,
  FaTimes,
  FaUser,
} from "react-icons/fa";
import { Link, NavLink } from "react-router-dom";
import { PLATFORMS_LIST } from "../../config/platforms";
import { useI18n } from "../../i18n/I18nContext";
import {
  detectPlatform,
  extractUrl,
  formatDuration,
  formatFileSize,
  isValidPlatformUrl,
  PLATFORM_LABELS,
} from "../../utils/validateUrl";
import RecentDownloads from "../RecentDownloads/RecentDownloads";
import SpatialSurface from "../SpatialSurface/SpatialSurface";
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

function formatElapsed(seconds) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function DownloaderShell({
  platformId,
  platformName,
  icon: Icon,
  title,
  subtitle,
  placeholder,
  tip,
  rule,
  channelCode = "CH-01",
  specTag = "HD · MP4/MP3",
  badge = "Sẵn sàng",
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
  elapsedSec = 0,
  error,
  errorInfo,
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
  onRetry,
  onClearResultOnly,
  onReset,
  onCopy,
  onRedownload,
}) {
  const { t } = useI18n();
  const [thumbFailed, setThumbFailed] = useState(false);
  const resultRef = useRef(null);
  const qualityGroupRef = useRef(null);

  useEffect(() => {
    setThumbFailed(false);
  }, [preview?.image]);

  // Smoothly scroll completed result card into view so mobile & desktop users see it immediately
  useEffect(() => {
    if (result && typeof resultRef.current?.scrollIntoView === "function") {
      resultRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [result]);

  const isDownloading = phase === "download";
  const isPreviewing = phase === "preview";
  const roundedProgress =
    progress !== null && Number.isFinite(progress)
      ? Math.max(0, Math.min(100, Math.round(progress)))
      : null;

  // Live non-blocking URL check while typing/pasting
  const cleanedUrl = extractUrl(url);
  const liveValid = Boolean(
    cleanedUrl && isValidPlatformUrl(platformId, cleanedUrl)
  );
  const liveDetected =
    !liveValid && cleanedUrl ? detectPlatform(cleanedUrl) : null;
  const liveWrongPlatform =
    liveDetected && liveDetected !== platformId
      ? {
          id: liveDetected,
          name: PLATFORM_LABELS[liveDetected] || liveDetected,
          route: `/download/${liveDetected}?url=${encodeURIComponent(
            cleanedUrl
          )}`,
        }
      : null;

  const highFps = preview?.fps && preview.fps >= 50 ? preview.fps : null;
  const qualityOptions = [
    {
      id: "best",
      label: highFps
        ? t("downloader.qualityBestFps", { fps: highFps })
        : t("downloader.qualityBest"),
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
    t("downloader.stepConnect"),
    t("downloader.stepDownload"),
    platformId === "capcut"
      ? t("downloader.stepDelogo")
      : t("downloader.stepProcess"),
    t("downloader.stepDone"),
  ];
  const activeStepIdx = getPipelineStepIndex(stage);
  const isPostProcessingStage =
    stage === "cleaning" || stage === "processing" || stage === "transcoding";

  let stageReassurance = "";
  if (stage === "cleaning") {
    stageReassurance = t("downloader.stageHintCleaning");
  } else if (stage === "transcoding") {
    stageReassurance = t("downloader.stageHintTranscoding");
  } else if (stage === "processing") {
    stageReassurance = t("downloader.stageHintProcessing");
  } else if (elapsedSec >= 12) {
    stageReassurance = t("downloader.stageHintSlow");
  }

  const healthStatus = serverHealth?.status || "online";
  const hwEncoder = serverHealth?.info?.h264Encoder;
  const isGpuEncoder =
    hwEncoder && hwEncoder !== "libx264" && hwEncoder !== "unknown";

  return (
    <div
      className="ts-wrap ts-dl-page ts-fade-up"
      data-platform={platformId}
    >
      {/* Platform Switcher Track */}
      <div className="ts-dl-switcher">
        <nav className="ts-tabs" aria-label={t("downloader.switcherAria")}>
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

      {/* Studio Header */}
      <header className="ts-dl-head">
        <div className="ts-dl-title-row">
          <span className={`ts-dl-badge ts-dl-badge-${platformId}`}>
            <Icon aria-hidden="true" />
          </span>
          <span className="ts-chip">{channelCode}</span>
          {healthStatus === "online" && (
            <span className="ts-chip ts-chip-success ts-dl-status-chip">
              <span className="ts-status-dot is-online" aria-hidden="true" />
              {t("downloader.healthOnline")}
              {isGpuEncoder ? " · GPU H.264" : ""}
            </span>
          )}
          {healthStatus === "checking" && (
            <span className="ts-chip ts-dl-status-chip">
              {t("downloader.healthChecking")}
            </span>
          )}
          {healthStatus === "degraded" && (
            <span className="ts-chip ts-chip-warn ts-dl-status-chip">
              <span className="ts-status-dot is-warn" aria-hidden="true" />
              {t("downloader.healthDegraded")}
            </span>
          )}
          {healthStatus === "offline" && (
            <span className="ts-chip ts-chip-error ts-dl-status-chip">
              <span className="ts-status-dot is-offline" aria-hidden="true" />
              {t("downloader.healthOffline")}
            </span>
          )}
        </div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </header>

      {/* 2-Column Studio Media Workbench */}
      <div className="ts-dl-workbench">
        {/* Left Column: Flat 2D Precision Control Console */}
        <section className="ts-surface ts-dl-console" aria-label={title}>
          {(healthStatus === "offline" || healthStatus === "degraded") &&
            serverHealth?.retry && (
              <div className="ts-dl-health-banner" role="status">
                <span>
                  {healthStatus === "degraded"
                    ? t("downloader.bannerDegraded")
                    : t("downloader.bannerOffline")}
                </span>
                <button
                  type="button"
                  className="ts-dl-retry-btn"
                  onClick={serverHealth.retry}
                >
                  <FaSyncAlt size={11} aria-hidden="true" />
                  <span>{t("downloader.retry")}</span>
                </button>
              </div>
            )}

          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy) onDownload();
            }}
          >
            <div className="ts-dl-label-row">
              <label htmlFor="ts-dl-url" className="ts-dl-label">
                <span className="ts-dl-step-pill">
                  {t("downloader.urlStepBadge")}
                </span>
                <span>
                  {t("downloader.urlLabel", { platform: platformName })}
                </span>
              </label>
            </div>

            <div
              className={
                "ts-dl-input-wrap" +
                (error ? " is-invalid" : liveValid ? " is-valid" : "")
              }
            >
              <span className="ts-dl-input-icon" aria-hidden="true">
                <FaLink size={13} />
              </span>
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
                  aria-label={t("downloader.clearUrl")}
                  title={t("downloader.clearUrl")}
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
                <span>{t("downloader.paste")}</span>
              </button>
            </div>

            {/* Live Non-Blocking Input Feedback (Only when idle and no error/result) */}
            {!error && !busy && !result && liveValid && (
              <p className="ts-dl-live-ready">
                <FaCheckCircle size={12} aria-hidden="true" />
                <span>
                  {t("downloader.pasteHintReady", { platform: platformName })}
                </span>
              </p>
            )}

            {!error && !busy && !result && liveWrongPlatform && (
              <div className="ts-dl-live-switch">
                <span>
                  {t("downloader.liveWrongPlatform", {
                    detected: liveWrongPlatform.name,
                  })}
                </span>
                <Link
                  to={liveWrongPlatform.route}
                  className="ts-dl-switch-btn"
                >
                  <span>
                    {t("downloader.switchPlatformCta", {
                      platform: liveWrongPlatform.name,
                    })}
                  </span>
                  <FaArrowRight size={11} aria-hidden="true" />
                </Link>
              </div>
            )}

            {/* Quality Selector */}
            {onQualityChange && (
              <div className="ts-dl-quality" ref={qualityGroupRef}>
                <span className="ts-dl-quality-label">
                  {t("downloader.qualityLabel")}
                </span>
                <div
                  className="ts-tabs ts-dl-quality-tabs"
                  role="radiogroup"
                  aria-label={t("downloader.qualityAria")}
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

            {/* Clear Primary vs Secondary Actions */}
            <div className="ts-dl-actions">
              <button
                type="submit"
                className="ts-btn ts-btn-lg ts-btn-accent ts-dl-primary-cta"
                disabled={busy}
              >
                {isDownloading ? (
                  <FaSpinner className="ts-spin" aria-hidden="true" />
                ) : (
                  <FaDownload aria-hidden="true" />
                )}
                <span>
                  {isDownloading
                    ? t("downloader.processingBtn")
                    : t("downloader.downloadBtn")}
                </span>
              </button>

              <button
                type="button"
                className="ts-btn ts-btn-lg ts-btn-light ts-dl-secondary-cta"
                disabled={busy}
                onClick={onPreview}
              >
                {isPreviewing ? (
                  <FaSpinner className="ts-spin" aria-hidden="true" />
                ) : (
                  <FaEye aria-hidden="true" />
                )}
                <span>
                  {isPreviewing
                    ? t("downloader.previewingBtn")
                    : t("downloader.previewBtn")}
                </span>
              </button>

              {(isDownloading || isPreviewing) && onCancelDownload && (
                <button
                  type="button"
                  className="ts-btn ts-btn-lg ts-btn-ghost"
                  onClick={onCancelDownload}
                >
                  <FaStopCircle size={14} aria-hidden="true" />
                  <span>{t("downloader.cancelBtn")}</span>
                </button>
              )}

              {!busy && (preview || result) && (
                <button
                  type="button"
                  className="ts-btn ts-btn-lg ts-btn-ghost"
                  onClick={onReset}
                >
                  <FaRedo size={13} aria-hidden="true" />
                  <span>{t("downloader.anotherVideoBtn")}</span>
                </button>
              )}
            </div>
          </form>

          {/* Inline Live Preview Activity Card (visible above fold on desktop & mobile) */}
          {isPreviewing && (
            <div className="ts-dl-activity" role="status" aria-live="polite">
              <div className="ts-dl-activity-head">
                <div className="ts-dl-activity-title">
                  <span className="ts-live-pulse" aria-hidden="true" />
                  <strong>
                    {t("downloader.previewBusyTitle", {
                      platform: platformName,
                    })}
                  </strong>
                </div>
                <span className="ts-chip">
                  {t("downloader.elapsedLabel", {
                    time: formatElapsed(elapsedSec),
                  })}
                </span>
              </div>
              <div className="ts-dl-bar" aria-hidden="true">
                <span className="is-indeterminate" />
              </div>
              <p className="ts-dl-activity-sub">
                {elapsedSec >= 12
                  ? t("downloader.stageHintSlow")
                  : t("downloader.previewBusySub")}
              </p>
            </div>
          )}

          {/* Realtime SSE Progress Bar & Pipeline Stepper */}
          {isDownloading && (
            <div className="ts-dl-progress" role="status" aria-live="polite">
              <div className="ts-dl-progress-head">
                <div className="ts-dl-activity-title">
                  <span className="ts-live-pulse" aria-hidden="true" />
                  <span>{stageLabel || t("downloader.preparingFallback")}</span>
                </div>
                <div className="ts-dl-progress-right">
                  <span className="ts-dl-elapsed">
                    {formatElapsed(elapsedSec)}
                  </span>
                  <strong>
                    {roundedProgress !== null && roundedProgress > 0
                      ? `${roundedProgress}%`
                      : t("downloader.connecting")}
                  </strong>
                </div>
              </div>
              <div
                className="ts-dl-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={roundedProgress ?? 0}
                aria-label={stageLabel || t("downloader.progressAria")}
              >
                <span
                  className={
                    (roundedProgress === null || roundedProgress === 0
                      ? "is-indeterminate"
                      : "") +
                    (isPostProcessingStage ? " is-active-processing" : "")
                  }
                  style={
                    roundedProgress !== null && roundedProgress > 0
                      ? { width: `${roundedProgress}%` }
                      : undefined
                  }
                />
              </div>
              <ol
                className="ts-dl-steps"
                aria-label={t("downloader.stepsAria")}
              >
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
                    <span className="ts-dl-step-dot" aria-hidden="true">
                      {idx < activeStepIdx && <FaCheck size={7} />}
                    </span>
                    <span>{label}</span>
                  </li>
                ))}
              </ol>
              {(speed || eta) && (
                <div className="ts-dl-progress-meta">
                  {speed && (
                    <span>{t("downloader.speedLabel", { speed })}</span>
                  )}
                  {eta && <span>{t("downloader.etaLabel", { eta })}</span>}
                </div>
              )}
              {stageReassurance && (
                <p className="ts-dl-stage-hint">{stageReassurance}</p>
              )}
            </div>
          )}

          {/* Clear, Actionable Error Card */}
          {error && (
            <div className="ts-dl-alert ts-dl-alert-error" role="alert">
              <FaExclamationCircle aria-hidden="true" />
              <div className="ts-dl-alert-body">
                <strong className="ts-dl-alert-title">{error}</strong>
                {errorInfo?.hint && (
                  <span className="ts-dl-alert-hint">{errorInfo.hint}</span>
                )}
                <div className="ts-dl-alert-actions">
                  {wrongPlatform && (
                    <Link to={wrongPlatform.route} className="ts-dl-switch-btn">
                      <span>
                        {t("downloader.switchPlatformCta", {
                          platform: wrongPlatform.name,
                        })}
                      </span>
                      <FaArrowRight size={11} aria-hidden="true" />
                    </Link>
                  )}
                  {errorInfo?.canRetry && onRetry && (
                    <button
                      type="button"
                      className="ts-dl-switch-btn"
                      onClick={onRetry}
                    >
                      <FaSyncAlt size={11} aria-hidden="true" />
                      <span>{t("downloader.retryAction")}</span>
                    </button>
                  )}
                  {errorInfo?.kind === "empty" && (
                    <button
                      type="button"
                      className="ts-dl-switch-btn"
                      onClick={onPaste}
                    >
                      <FaPaste size={11} aria-hidden="true" />
                      <span>{t("downloader.paste")}</span>
                    </button>
                  )}
                  {errorInfo?.kind === "invalid" && url && (
                    <button
                      type="button"
                      className="ts-dl-switch-btn"
                      onClick={onClear}
                    >
                      <FaTimes size={11} aria-hidden="true" />
                      <span>{t("downloader.clearUrl")}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Status Notice (shown for cancel / copy; hidden when Result Card is already visible) */}
          <div role="status" aria-live="polite">
            {notice && !result && (
              <div className="ts-dl-alert ts-dl-alert-success">
                <FaCheck aria-hidden="true" />
                <span>{notice}</span>
              </div>
            )}
          </div>

          {/* Unmistakable Completed Result Card */}
          {result && (
            <div
              ref={resultRef}
              className="ts-dl-result ts-fade-up"
              role="region"
              aria-label={t("downloader.resultBadge")}
            >
              <div className="ts-dl-result-top">
                <span className="ts-chip ts-chip-success">
                  <FaCheckCircle size={11} aria-hidden="true" />
                  {t("downloader.resultBadge")}
                </span>
                <div className="ts-dl-result-badges">
                  {result.quality && (
                    <span className="ts-chip">
                      {result.quality === "best"
                        ? t("downloader.qualityBest")
                        : result.quality.toUpperCase()}
                    </span>
                  )}
                  {result.elapsedSec > 0 && (
                    <span className="ts-chip">
                      {t("downloader.resultDuration", {
                        time: formatElapsed(result.elapsedSec),
                      })}
                    </span>
                  )}
                </div>
              </div>

              <div className="ts-dl-result-info">
                {showThumb ? (
                  <img
                    src={preview.image}
                    alt=""
                    className="ts-dl-result-thumb"
                    aria-hidden="true"
                  />
                ) : (
                  <span className="ts-dl-result-icon" aria-hidden="true">
                    <FaFileVideo />
                  </span>
                )}
                <div className="ts-dl-result-text">
                  <strong title={result.file}>{result.file}</strong>
                  <span>
                    {t("downloader.fileReady")}
                    {resultSizeStr ? ` · ${resultSizeStr}` : ""}
                  </span>
                </div>
              </div>

              <p className="ts-dl-result-hint">
                {t("downloader.resultSaveHint")}
              </p>

              <div className="ts-dl-result-primary">
                <a
                  className="ts-btn ts-btn-lg ts-btn-success ts-dl-save-cta"
                  href={result.href}
                  download={result.file || undefined}
                  rel="noreferrer"
                >
                  <FaDownload aria-hidden="true" />
                  <span>
                    {t("downloader.saveFile")}
                    {resultSizeStr ? ` (${resultSizeStr})` : ""} ↗
                  </span>
                </a>
              </div>

              <div className="ts-dl-result-actions">
                <button
                  type="button"
                  className="ts-btn ts-btn-light"
                  onClick={onReset}
                >
                  <FaRedo size={12} aria-hidden="true" />
                  <span>{t("downloader.downloadAnother")}</span>
                </button>
                {onClearResultOnly && (
                  <button
                    type="button"
                    className="ts-btn ts-btn-ghost"
                    onClick={() => {
                      onClearResultOnly();
                      if (
                        typeof qualityGroupRef.current?.scrollIntoView ===
                        "function"
                      ) {
                        qualityGroupRef.current.scrollIntoView({
                          behavior: "smooth",
                          block: "nearest",
                        });
                      }
                    }}
                  >
                    <FaSlidersH size={12} aria-hidden="true" />
                    <span>{t("downloader.pickOtherQuality")}</span>
                  </button>
                )}
                {onCopy && (
                  <button
                    type="button"
                    className="ts-btn ts-btn-ghost"
                    onClick={onCopy}
                  >
                    {copied ? (
                      <FaCheck size={12} aria-hidden="true" />
                    ) : (
                      <FaRegCopy size={12} aria-hidden="true" />
                    )}
                    <span>
                      {copied
                        ? t("downloader.copied")
                        : t("downloader.copyLink")}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Restrained 3D Optical Preview / Standby Monitor */}
        <aside
          className={
            "ts-dl-monitor-col" +
            (!preview && !isPreviewing ? " is-standby" : "")
          }
          aria-label={t("downloader.monitorAria")}
        >
          <SpatialSurface
            maxTilt={2.5}
            disabled={busy}
            glare
            className="ts-surface ts-dl-monitor"
          >
            {isPreviewing && !preview ? (
              <div
                className="ts-dl-skeleton"
                aria-label={t("downloader.loadingPreviewAria")}
                aria-busy="true"
              >
                <div className="ts-monitor-bezel">
                  <span>LOADING · {channelCode}</span>
                  <span className="ts-chip">{t("downloader.loadingChip")}</span>
                </div>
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
            ) : preview ? (
              <div
                className="ts-dl-preview-body ts-fade-up"
                aria-label={t("downloader.previewAria")}
              >
                <div className="ts-monitor-bezel ts-z-1">
                  <span>PREVIEW · {channelCode}</span>
                  <span className="ts-chip ts-chip-success">
                    {platformName}
                  </span>
                </div>

                {showThumb && (
                  <div className="ts-dl-thumb-wrap">
                    <img
                      src={preview.image}
                      alt={preview.title || `Video ${platformName}`}
                      onError={() => setThumbFailed(true)}
                    />
                    {durationStr && (
                      <span className="ts-dl-duration ts-z-2">
                        {durationStr}
                      </span>
                    )}
                  </div>
                )}

                <div className="ts-dl-preview-info">
                  <span className="ts-eyebrow">
                    {t("downloader.previewEyebrow", { platform: platformName })}
                  </span>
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
                          "ts-chip" +
                          (preview.fps >= 50 ? " ts-chip-accent" : "")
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
                        {quality === "best"
                          ? t("downloader.downloadBest")
                          : t("downloader.downloadQuality", {
                              quality: quality.toUpperCase(),
                            })}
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
                        <span>
                          {copied
                            ? t("downloader.copied")
                            : t("downloader.copyLink")}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="ts-dl-standby">
                <div className="ts-monitor-bezel ts-z-1">
                  <span>STANDBY · {channelCode}</span>
                  <span className="ts-chip ts-chip-success">{badge}</span>
                </div>

                <div className="ts-standby-viewport" aria-hidden="true">
                  <span className="ts-vf-corner tl" />
                  <span className="ts-vf-corner tr" />
                  <span className="ts-vf-corner bl" />
                  <span className="ts-vf-corner br" />
                  <div className="ts-standby-core ts-z-2">
                    <span className={`ts-dl-badge ts-dl-badge-${platformId}`}>
                      <Icon />
                    </span>
                    <strong>{specTag}</strong>
                  </div>
                </div>

                <p className="ts-standby-text">
                  {t("downloader.standbyTextBefore")}{" "}
                  <strong>{t("downloader.standbyTextStrong")}</strong>{" "}
                  {t("downloader.standbyTextAfter")}
                </p>

                {rule && (
                  <div className="ts-standby-rule">
                    <span>{t("downloader.supportedFormats")}</span>
                    <code>{rule}</code>
                  </div>
                )}
              </div>
            )}
          </SpatialSurface>
        </aside>
      </div>

      {/* Recent Downloads on This Device */}
      <RecentDownloads onRedownload={onRedownload} />

      {/* Helpful Tip Strip */}
      <aside className="ts-dl-tip">
        <p>
          <strong>{t("downloader.quickTipLabel")}</strong> {tip}
        </p>
        <Link to="/guide" className="ts-dl-tip-link">
          {t("downloader.viewDetailedGuide")}{" "}
          <FaArrowRight size={11} aria-hidden="true" />
        </Link>
      </aside>
    </div>
  );
}
