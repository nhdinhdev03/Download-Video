import { memo, useEffect, useState, useSyncExternalStore } from "react";
import { FaCheck } from "react-icons/fa";
import { useI18n } from "../../i18n/I18nContext";
import { formatElapsed } from "../../utils/validateUrl";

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

/**
 * Isolated high-frequency progress & elapsed-time panel.
 * Subscribes only to the lightweight progress store so SSE ticks and 1s elapsed updates
 * NEVER trigger re-renders in DownloaderShell, CoverStage, URL input, or RecentDownloads.
 * Intentionally omits aria-live so screen readers are never spammed with every percentage tick.
 */
function DownloadProgressPanel({ progressStore, platformId, platformName }) {
  const { t } = useI18n();
  const snap = useSyncExternalStore(
    progressStore.subscribe,
    progressStore.getSnapshot,
    progressStore.getSnapshot
  );

  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!snap.active) {
      setElapsedSec(0);
      return undefined;
    }
    const base = snap.startedAt || Date.now();
    setElapsedSec(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    const id = setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [snap.active, snap.startedAt]);

  if (!snap.active) {
    return null;
  }

  if (snap.mode === "preview") {
    return (
      <div className="ts-dl-activity">
        <div className="ts-dl-activity-head">
          <div className="ts-dl-activity-title">
            <span className="ts-live-pulse" aria-hidden="true" />
            <strong>
              {t("downloader.previewBusyTitle", { platform: platformName })}
            </strong>
          </div>
          <span className="ts-chip">
            {t("downloader.elapsedLabel", { time: formatElapsed(elapsedSec) })}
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
    );
  }

  const roundedProgress =
    snap.progress !== null && Number.isFinite(snap.progress)
      ? Math.max(0, Math.min(100, Math.round(snap.progress)))
      : null;

  const pipelineSteps = [
    t("downloader.stepConnect"),
    t("downloader.stepDownload"),
    platformId === "capcut"
      ? t("downloader.stepDelogo")
      : t("downloader.stepProcess"),
    t("downloader.stepDone"),
  ];
  const activeStepIdx = getPipelineStepIndex(snap.stage);
  const isPostProcessingStage =
    snap.stage === "cleaning" ||
    snap.stage === "processing" ||
    snap.stage === "transcoding";

  let stageReassurance = "";
  if (snap.stage === "cleaning") {
    stageReassurance = t("downloader.stageHintCleaning");
  } else if (snap.stage === "transcoding") {
    stageReassurance = t("downloader.stageHintTranscoding");
  } else if (snap.stage === "processing") {
    stageReassurance = t("downloader.stageHintProcessing");
  } else if (elapsedSec >= 12) {
    stageReassurance = t("downloader.stageHintSlow");
  }

  return (
    <div className="ts-dl-progress">
      <div className="ts-dl-progress-head">
        <div className="ts-dl-activity-title">
          <span className="ts-live-pulse" aria-hidden="true" />
          <span>{snap.stageLabel || t("downloader.preparingFallback")}</span>
        </div>
        <div className="ts-dl-progress-right">
          <span className="ts-dl-elapsed">{formatElapsed(elapsedSec)}</span>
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
        aria-valuenow={roundedProgress ?? undefined}
        aria-valuetext={
          roundedProgress !== null && roundedProgress > 0
            ? `${roundedProgress}%`
            : snap.stageLabel || t("downloader.connecting")
        }
        aria-label={snap.stageLabel || t("downloader.progressAria")}
      >
        <span
          className={
            (roundedProgress === null || roundedProgress === 0
              ? "is-indeterminate"
              : "") + (isPostProcessingStage ? " is-active-processing" : "")
          }
          style={
            roundedProgress !== null && roundedProgress > 0
              ? { transform: `scaleX(${roundedProgress / 100})` }
              : undefined
          }
        />
      </div>

      <ol className="ts-dl-steps" aria-label={t("downloader.stepsAria")}>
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

      {(snap.speed || snap.eta) && (
        <div className="ts-dl-progress-meta">
          {snap.speed && (
            <span>{t("downloader.speedLabel", { speed: snap.speed })}</span>
          )}
          {snap.eta && (
            <span>{t("downloader.etaLabel", { eta: snap.eta })}</span>
          )}
        </div>
      )}

      {stageReassurance && (
        <p className="ts-dl-stage-hint">{stageReassurance}</p>
      )}
    </div>
  );
}

export default memo(DownloadProgressPanel);
