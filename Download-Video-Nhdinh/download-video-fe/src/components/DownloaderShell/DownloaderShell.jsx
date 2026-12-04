import { useEffect, useMemo, useRef, useState } from "react";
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
import { buildFormatOptions, formatCodecLabel } from "../../utils/formatOptions";
import {
  detectPlatform,
  extractUrl,
  formatDuration,
  formatElapsed,
  formatFileSize,
  isValidPlatformUrl,
  PLATFORM_LABELS,
} from "../../utils/validateUrl";
import CoverStage from "../CoverStage/CoverStage";
import RecentDownloads from "../RecentDownloads/RecentDownloads";
import DownloadProgressPanel from "./DownloadProgressPanel";
import "./DownloaderShell.scss";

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
  compatMode = "compatible",
  onCompatModeChange,
  inputRef,
  busy,
  phase,
  pasteAck = "",
  progressStore,
  announcement = "",
  error,
  errorInfo,
  wrongPlatform,
  notice,
  result,
  preview,
  copied,
  onUrlChange,
  onPasteText,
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
  const qualityGroupRef = useRef(null);

  useEffect(() => {
    setThumbFailed(false);
  }, [preview?.image]);

  const isDownloading = phase === "download";
  const isPreviewing = phase === "preview";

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

  const { options: formatOptions, isSingleOption } = useMemo(
    () => buildFormatOptions(preview, t),
    [preview, t]
  );

  const selectedOption = useMemo(
    () => formatOptions.find((opt) => opt.id === quality) || formatOptions[0] || null,
    [formatOptions, quality]
  );
  const activeDetail = selectedOption?.detail || null;
  const activeCodec = formatCodecLabel(activeDetail?.vcodec || preview?.vcodec || "");
  const activeHdr = activeDetail ? Boolean(activeDetail.hdr) : Boolean(preview?.hdr);

  const durationStr = formatDuration(preview?.duration);
  const sizeStr = formatFileSize(activeDetail?.filesize ?? preview?.filesize);
  const resultSizeStr = formatFileSize(result?.size);
  const resultCodecLabel = formatCodecLabel(result?.codec);
  const needsPlaybackTip =
    Boolean(result?.codec) &&
    ["av1", "vp9", "hevc"].includes(String(result.codec).toLowerCase());
  const showThumb = Boolean(preview?.image) && !thumbFailed;

  const healthStatus = serverHealth?.status || "online";
  const hwEncoder = serverHealth?.info?.h264Encoder;
  const hwHevcEncoder = serverHealth?.info?.hevcEncoder;
  const isGpuEncoder =
    hwEncoder && hwEncoder !== "libx264" && hwEncoder !== "unknown";
  const isGpuHevc =
    hwHevcEncoder && hwHevcEncoder !== "libx265" && hwHevcEncoder !== "unknown";
  const gpuLabel = isGpuEncoder
    ? isGpuHevc
      ? " · GPU H.264/HEVC"
      : " · GPU H.264"
    : "";
  const missingFfmpeg =
    healthStatus === "online" && serverHealth?.info?.ffmpeg === false;

  const canRetryPrimary = Boolean(error && errorInfo?.canRetry && onRetry);
  const revealKey = preview
    ? `${preview.id || preview.sourceUrl || "ready"}`
    : "standby";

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
              {gpuLabel}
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

      {/* Seamless Unified Video Download Card ("Thẻ tải video liền mạch") */}
      <section className="ts-surface ts-dl-card" aria-label={title}>
        {/* Dedicated polite screen-reader announcer for key state milestones ONLY (no % spam) */}
        <div
          className="ts-sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {announcement}
        </div>

        {(healthStatus === "offline" ||
          healthStatus === "degraded" ||
          missingFfmpeg) &&
          serverHealth?.retry && (
            <div className="ts-dl-health-banner" role="status">
              <span>
                {healthStatus === "degraded"
                  ? t("downloader.bannerDegraded")
                  : missingFfmpeg
                  ? t("downloader.bannerNoFfmpeg")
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
            if (canRetryPrimary) {
              onRetry();
            } else if (!isDownloading) {
              onDownload();
            }
          }}
        >
          {/* Zone 1: Always-editable URL input & 1-tap Paste */}
          <div className="ts-dl-input-zone">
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
                aria-invalid={Boolean(error)}
                onChange={(event) => onUrlChange(event.target.value)}
                onPaste={(event) => {
                  const text = event.clipboardData?.getData("text");
                  if (text && onPasteText) {
                    event.preventDefault();
                    onPasteText(text);
                  }
                }}
                autoComplete="off"
                spellCheck={false}
                placeholder={placeholder}
              />
              {url && (
                <button
                  type="button"
                  className="ts-field-clear"
                  onClick={onClear}
                  aria-label={t("downloader.clearUrl")}
                  title={t("downloader.clearUrl")}
                >
                  <FaTimes size={13} />
                </button>
              )}
              <button
                type="button"
                className="ts-field-btn"
                onClick={onPaste}
              >
                <FaPaste size={13} aria-hidden="true" />
                <span>{t("downloader.paste")}</span>
              </button>
            </div>

            {/* Reserved inline status slot (prevents button jump when feedback appears) */}
            <div className="ts-dl-inline-slot">
              {pasteAck && isPreviewing ? (
                <p className="ts-dl-live-ack">
                  <FaSpinner className="ts-spin" size={11} aria-hidden="true" />
                  <span>{pasteAck}</span>
                </p>
              ) : !error && !busy && !result && liveWrongPlatform ? (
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
              ) : !error && !busy && !result && liveValid && !preview ? (
                <p className="ts-dl-live-ready">
                  <FaCheckCircle size={12} aria-hidden="true" />
                  <span>
                    {t("downloader.pasteHintReady", { platform: platformName })}
                  </span>
                </p>
              ) : null}
            </div>
          </div>

          {/* Zone 2: Unified Media & Decision Stage (Reserved Cover + Stationary Info & Primary CTA) */}
          <div className="ts-dl-stage-grid">
            <div className="ts-dl-cover-col">
              <CoverStage
                platformId={platformId}
                platformName={platformName}
                icon={Icon}
                specTag={specTag}
                channelCode={channelCode}
                preview={preview}
                isLoading={isPreviewing}
                showThumb={showThumb}
                onThumbError={() => setThumbFailed(true)}
                durationStr={durationStr}
                portraitLabel={t("downloader.aspectPortrait")}
              />
            </div>

            <div className="ts-dl-decision-col">
              {/* Stationary Info Block with single coordinated reveal when preview arrives */}
              <div
                key={revealKey}
                className={
                  "ts-dl-meta-block" + (preview ? " is-revealed" : "")
                }
              >
                <div className="ts-dl-meta-top">
                  <span className="ts-eyebrow ts-dl-meta-eyebrow">
                    {preview
                      ? t("downloader.previewEyebrow", {
                          platform: platformName,
                        })
                      : `${channelCode} · ${platformName}`}
                  </span>
                  <span
                    className={
                      "ts-chip" +
                      (preview || result
                        ? " ts-chip-success"
                        : isPreviewing
                        ? " ts-chip-accent"
                        : "")
                    }
                  >
                    {result
                      ? t("downloader.resultFileReady")
                      : isPreviewing
                      ? t("downloader.loadingChip")
                      : badge}
                  </span>
                </div>

                {preview ? (
                  <>
                    <h2 className="ts-dl-video-title" title={preview.title}>
                      {preview.title || `Video ${platformName}`}
                    </h2>
                    <div className="ts-dl-meta-chips">
                      {preview.uploader && (
                        <span className="ts-chip">
                          <FaUser size={10} aria-hidden="true" />
                          {preview.uploader}
                        </span>
                      )}
                      {preview.height && (
                        <span className="ts-chip ts-chip-accent">
                          {preview.width && preview.height
                            ? `${preview.width}×${preview.height}`
                            : `${preview.height}p`}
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
                      {activeHdr && (
                        <span className="ts-chip ts-chip-accent">HDR</span>
                      )}
                      {activeCodec && (
                        <span className="ts-chip">{activeCodec}</span>
                      )}
                      {durationStr && (
                        <span className="ts-chip">
                          <FaClock size={10} aria-hidden="true" />
                          {durationStr}
                        </span>
                      )}
                      {sizeStr && (
                        <span className="ts-chip">
                          <FaHdd size={10} aria-hidden="true" />
                          {t("downloader.estimatedSize", { size: sizeStr })}
                        </span>
                      )}
                    </div>
                  </>
                ) : isPreviewing ? (
                  <div className="ts-dl-meta-loading" aria-hidden="true">
                    <div className="ts-skel-box ts-skel-title" />
                    <div className="ts-skel-box ts-skel-title short" />
                    <div className="ts-skel-chips">
                      <div className="ts-skel-box ts-skel-chip" />
                      <div className="ts-skel-box ts-skel-chip" />
                    </div>
                  </div>
                ) : (
                  <div className="ts-dl-standby-copy">
                    <p>
                      {t("downloader.standbyTextBefore")}{" "}
                      <strong>{t("downloader.standbyTextStrong")}</strong>{" "}
                      {t("downloader.standbyTextAfter")}
                    </p>
                    {rule && (
                      <code className="ts-dl-rule-code">{rule}</code>
                    )}
                  </div>
                )}
              </div>

              {/* Decision-Friendly Format Picker (automatically skipped when backend has only 1 option) */}
              {onQualityChange && (
                <div className="ts-dl-quality" ref={qualityGroupRef}>
                  {isSingleOption ? (
                    <div className="ts-dl-single-format">
                      <span className="ts-dl-quality-label">
                        {t("downloader.formatSingleLabel")}
                      </span>
                      <span className="ts-chip ts-chip-accent">
                        {formatOptions[0]?.label}
                      </span>
                    </div>
                  ) : (
                    <>
                      <span className="ts-dl-quality-label">
                        {t("downloader.qualityLabel")}
                      </span>
                      <div
                        className="ts-tabs ts-dl-quality-tabs"
                        role="radiogroup"
                        aria-label={t("downloader.qualityAria")}
                      >
                        {formatOptions.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={quality === opt.id}
                            className={
                              "ts-tab" +
                              (quality === opt.id ? " is-active" : "")
                            }
                            disabled={isDownloading}
                            onClick={() => onQualityChange(opt.id)}
                          >
                            {opt.isAudio && (
                              <FaMusic size={11} aria-hidden="true" />
                            )}
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* YouTube Codec Compatibility Mode Selector (H.264/HEVC universal vs lossless AV1/VP9/HDR) */}
              {platformId === "youtube" &&
                onCompatModeChange &&
                quality !== "mp3" && (
                  <div className="ts-dl-compat">
                    <span className="ts-dl-quality-label">
                      {t("downloader.compatLabel")}
                    </span>
                    <div
                      className="ts-tabs ts-dl-compat-tabs"
                      role="radiogroup"
                      aria-label={t("downloader.compatAria")}
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={compatMode === "compatible"}
                        className={
                          "ts-tab" +
                          (compatMode === "compatible" ? " is-active" : "")
                        }
                        disabled={isDownloading}
                        onClick={() => onCompatModeChange("compatible")}
                      >
                        <span>{t("downloader.compatUniversal")}</span>
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={compatMode === "original"}
                        className={
                          "ts-tab" +
                          (compatMode === "original" ? " is-active" : "")
                        }
                        disabled={isDownloading}
                        onClick={() => onCompatModeChange("original")}
                      >
                        <span>{t("downloader.compatOriginal")}</span>
                      </button>
                    </div>
                    <p className="ts-dl-compat-hint">
                      {compatMode === "original"
                        ? t("downloader.compatHintOriginal")
                        : t("downloader.compatHintUniversal")}
                    </p>
                  </div>
                )}

              {/* Anchored Single Primary Action + Contextual Secondary Controls */}
              <div className="ts-dl-actions">
                {canRetryPrimary ? (
                  <button
                    type="submit"
                    className="ts-btn ts-btn-lg ts-btn-accent ts-dl-primary-cta"
                  >
                    <FaSyncAlt size={13} aria-hidden="true" />
                    <span>{t("downloader.retryAction")}</span>
                  </button>
                ) : result ? (
                  <a
                    className="ts-btn ts-btn-lg ts-btn-success ts-dl-primary-cta"
                    href={result.href}
                    download={result.file || undefined}
                    rel="noreferrer"
                  >
                    <FaDownload aria-hidden="true" />
                    <span>
                      {t("downloader.saveFile")}
                      {resultSizeStr ? ` (${resultSizeStr})` : ""}
                    </span>
                  </a>
                ) : (
                  <button
                    type="submit"
                    className="ts-btn ts-btn-lg ts-btn-accent ts-dl-primary-cta"
                    disabled={isDownloading}
                  >
                    {isDownloading ? (
                      <FaSpinner className="ts-spin" aria-hidden="true" />
                    ) : (
                      <FaDownload aria-hidden="true" />
                    )}
                    <span>
                      {isDownloading
                        ? t("downloader.downloadingBtn")
                        : t("downloader.downloadBtn")}
                    </span>
                  </button>
                )}

                {!busy && !preview && !result && (
                  <button
                    type="button"
                    className="ts-btn ts-btn-lg ts-btn-light ts-dl-secondary-cta"
                    onClick={onPreview}
                  >
                    <FaEye aria-hidden="true" />
                    <span>{t("downloader.previewBtn")}</span>
                  </button>
                )}

                {(isDownloading || isPreviewing) && onCancelDownload && (
                  <button
                    type="button"
                    className="ts-btn ts-btn-lg ts-btn-ghost"
                    onClick={onCancelDownload}
                  >
                    <FaStopCircle size={14} aria-hidden="true" />
                    <span>{t("downloader.stopWaitingBtn")}</span>
                  </button>
                )}

                {!busy && (preview || result) && onCopy && (
                  <button
                    type="button"
                    className={
                      "ts-btn ts-btn-lg ts-btn-ghost" +
                      (copied ? " is-copied" : "")
                    }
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

                {!busy && (preview || result) && (
                  <button
                    type="button"
                    className="ts-btn ts-btn-lg ts-btn-ghost"
                    onClick={onReset}
                  >
                    <FaRedo size={12} aria-hidden="true" />
                    <span>{t("downloader.anotherVideoBtn")}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </form>

        {/* Zone 3: Isolated High-Frequency Progress Panel (zero parent re-renders) */}
        {progressStore && (
          <DownloadProgressPanel
            progressStore={progressStore}
            platformId={platformId}
            platformName={platformName}
          />
        )}

        {/* Clear, Actionable Error Card (preserves URL & valid choices for 1-click retry) */}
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

        {/* Non-error Status Notice (e.g. stopped waiting in UI / copied link) */}
        {notice && !result && !error && (
          <div className="ts-dl-alert ts-dl-alert-success">
            <FaCheck aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        {/* Honest Completed Result Strip */}
        {result && (
          <div
            className="ts-dl-result ts-fade-up"
            role="region"
            aria-label={t("downloader.resultFileReady")}
          >
            <div className="ts-dl-result-top">
              <div className="ts-dl-result-status-group">
                <span className="ts-chip ts-chip-success">
                  <FaCheckCircle size={11} aria-hidden="true" />
                  {t("downloader.resultFileReady")}
                </span>
                {result.browserTriggered && (
                  <span className="ts-dl-result-started">
                    {t("downloader.resultBrowserStarted")}
                  </span>
                )}
              </div>
              <div className="ts-dl-result-badges">
                {resultCodecLabel && (
                  <span className="ts-chip ts-chip-accent">
                    {resultCodecLabel}
                  </span>
                )}
                {platformId === "youtube" &&
                  !result.transcoded &&
                  result.quality !== "mp3" && (
                    <span className="ts-chip ts-chip-success">
                      {t("downloader.resultOriginalQualityNote")}
                    </span>
                  )}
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

            {result.transcoded && (
              <p className="ts-dl-result-hint">
                {resultCodecLabel
                  ? t("downloader.resultTranscodedCompatNote", {
                      codec: resultCodecLabel,
                    })
                  : t("downloader.resultTranscodedNote")}
              </p>
            )}

            {needsPlaybackTip && (
              <p className="ts-dl-codec-tip">
                {t("downloader.resultCodecPlaybackTip", {
                  codec: resultCodecLabel,
                })}
              </p>
            )}

            <div className="ts-dl-result-info">
              <span className="ts-dl-result-icon" aria-hidden="true">
                <FaFileVideo />
              </span>
              <div className="ts-dl-result-text">
                <strong title={result.file}>{result.file}</strong>
                <span>
                  {resultSizeStr
                    ? `${t("downloader.resultFileReady")} · ${resultSizeStr}`
                    : t("downloader.resultFileReady")}
                </span>
              </div>
              {onClearResultOnly && !isSingleOption && (
                <button
                  type="button"
                  className="ts-btn ts-btn-ghost ts-dl-result-switch"
                  onClick={() => {
                    onClearResultOnly();
                    qualityGroupRef.current?.scrollIntoView?.({
                      behavior: "smooth",
                      block: "nearest",
                    });
                  }}
                >
                  <FaSlidersH size={12} aria-hidden="true" />
                  <span>{t("downloader.pickOtherQuality")}</span>
                </button>
              )}
            </div>

            <p className="ts-dl-result-hint">{t("downloader.resultSaveHint")}</p>
          </div>
        )}
      </section>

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
