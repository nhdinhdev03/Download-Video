import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useI18n } from "../i18n/I18nContext";
import { API_BASE, API_ORIGIN } from "../utils/api";
import { addRecentItem, normalizeRecentUrl } from "../utils/recentHistory";
import {
  detectPlatform,
  extractUrl,
  isValidPlatformUrl,
  PLATFORM_LABELS,
} from "../utils/validateUrl";
import { useClipboardCopy } from "./useClipboardCopy";

const PREVIEW_TIMEOUT_MS = 45000;
const SSE_IDLE_TIMEOUT_MS = 180000;

const IDLE_PROGRESS = Object.freeze({
  active: false,
  mode: "idle",
  stage: "",
  stageLabel: "",
  progress: null,
  speed: "",
  eta: "",
  startedAt: 0,
});

function createProgressStore() {
  let state = IDLE_PROGRESS;
  let pendingPatch = null;
  let rafId = null;
  const listeners = new Set();

  function emit() {
    for (const listener of listeners) {
      listener();
    }
  }

  function flushNow() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (pendingPatch) {
      state = { ...state, ...pendingPatch };
      pendingPatch = null;
      emit();
    }
  }

  return {
    getSnapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (patch, immediate = false) => {
      if (immediate) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        state = { ...state, ...(pendingPatch || {}), ...patch };
        pendingPatch = null;
        emit();
        return;
      }
      pendingPatch = { ...(pendingPatch || {}), ...patch };
      if (rafId === null) {
        if (typeof requestAnimationFrame === "function") {
          rafId = requestAnimationFrame(flushNow);
        } else {
          flushNow();
        }
      }
    },
    reset: () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      pendingPatch = null;
      if (state !== IDLE_PROGRESS) {
        state = IDLE_PROGRESS;
        emit();
      }
    },
    destroy: () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      pendingPatch = null;
      listeners.clear();
    },
  };
}

export function useDownloader(platform, options = {}) {
  const { rule = "", onServerIssue } = options;
  const { search, state } = useLocation();
  const { t } = useI18n();
  const platformName = PLATFORM_LABELS[platform] || platform;

  const [url, setUrl] = useState("");
  const [quality, setQuality] = useState("best");
  const [compatMode, setCompatMode] = useState("compatible");
  const [phase, setPhase] = useState("idle");
  const [pasteAck, setPasteAck] = useState("");
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [errorInfo, setErrorInfo] = useState(null);
  const [wrongPlatform, setWrongPlatform] = useState(null);
  const [notice, setNotice] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const {
    copiedKey,
    copy: copyToClipboard,
    resetCopy,
  } = useClipboardCopy();
  const copied = copiedKey === "source";

  const progressStoreRef = useRef(null);
  if (!progressStoreRef.current) {
    progressStoreRef.current = createProgressStore();
  }

  const requestRef = useRef(null);
  const previewTimerRef = useRef(null);
  const streamRef = useRef(null);
  const sseWatchdogRef = useRef(null);
  const inputRef = useRef(null);
  const startedAtRef = useRef(0);

  // Monotonic sequence counters & synchronous download lock prevent stale overwrites and duplicate starts
  const previewSeqRef = useRef(0);
  const downloadSeqRef = useRef(0);
  const downloadLockRef = useRef(false);
  const phaseRef = useRef("idle");
  phaseRef.current = phase;
  const previewRef = useRef(null);
  previewRef.current = preview;
  const handledRecentNonceRef = useRef(null);
  const tRef = useRef(t);
  tRef.current = t;
  const onServerIssueRef = useRef(onServerIssue);
  onServerIssueRef.current = onServerIssue;

  const busy = phase !== "idle";

  const clearSseWatchdog = useCallback(() => {
    if (sseWatchdogRef.current) {
      clearTimeout(sseWatchdogRef.current);
      sseWatchdogRef.current = null;
    }
  }, []);

  const cancelActive = useCallback(() => {
    previewSeqRef.current += 1;
    downloadSeqRef.current += 1;
    downloadLockRef.current = false;

    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    clearSseWatchdog();

    requestRef.current?.abort();
    requestRef.current = null;

    if (streamRef.current) {
      streamRef.current.close();
      streamRef.current = null;
    }
    progressStoreRef.current.reset();
  }, [clearSseWatchdog]);

  useEffect(() => {
    const store = progressStoreRef.current;
    return () => {
      cancelActive();
      store.destroy();
    };
  }, [cancelActive]);

  const reset = useCallback(
    (nextUrl = "") => {
      cancelActive();
      setUrl(nextUrl);
      setQuality("best");
      setPhase("idle");
      setPasteAck("");
      setPreview(null);
      setResult(null);
      setError("");
      setErrorInfo(null);
      setWrongPlatform(null);
      setNotice("");
      resetCopy();
    },
    [cancelActive, resetCopy]
  );

  // URL input stays editable at all times; changing link clears stale video data immediately
  const handleUrlChange = useCallback(
    (nextValue) => {
      cancelActive();
      setUrl(nextValue);
      setQuality("best");
      setPhase("idle");
      setPasteAck("");
      setPreview(null);
      setResult(null);
      setError("");
      setErrorInfo(null);
      setWrongPlatform(null);
      setNotice("");
      resetCopy();
    },
    [cancelActive, resetCopy]
  );

  const clearResultOnly = useCallback(() => {
    setResult(null);
    setNotice("");
    setError("");
    setErrorInfo(null);
  }, []);

  // Truthfully separates "stopped waiting in UI" from confirmed server-side cancellation
  const cancelDownload = useCallback(() => {
    const wasDownloading = phaseRef.current === "download";
    cancelActive();
    setPhase("idle");
    setPasteAck("");
    setError("");
    setErrorInfo(null);
    const msg = wasDownloading
      ? tRef.current("downloader.notices.stoppedWaiting")
      : tRef.current("downloader.notices.stoppedPreview");
    setNotice(msg);
    setAnnouncement(tRef.current("downloader.a11y.stoppedWaiting"));
  }, [cancelActive]);

  const validateForPlatform = useCallback(
    (rawValue, action = "download") => {
      const trimmed = (rawValue || "").trim();
      if (!trimmed) {
        setWrongPlatform(null);
        const msg = tRef.current("downloader.errors.emptyUrl", {
          platform: platformName,
        });
        setError(msg);
        setErrorInfo({
          kind: "empty",
          hint: rule
            ? tRef.current("downloader.errors.invalidUrlHint", { rule })
            : "",
          canRetry: false,
          lastAction: action,
        });
        setAnnouncement(msg);
        return null;
      }

      const cleaned = extractUrl(trimmed);
      if (!cleaned) {
        setWrongPlatform(null);
        const msg = tRef.current("downloader.errors.invalidUrl", {
          platform: platformName,
        });
        setError(msg);
        setErrorInfo({
          kind: "invalid",
          hint: rule
            ? tRef.current("downloader.errors.invalidUrlHint", { rule })
            : "",
          canRetry: false,
          lastAction: action,
        });
        setAnnouncement(msg);
        return null;
      }

      if (!isValidPlatformUrl(platform, cleaned)) {
        const detected = detectPlatform(cleaned);
        if (detected && detected !== platform) {
          const detectedName = PLATFORM_LABELS[detected] || detected;
          setWrongPlatform({
            id: detected,
            name: detectedName,
            route: `/download/${detected}?url=${encodeURIComponent(cleaned)}`,
          });
          const msg = tRef.current("downloader.errors.wrongPlatform", {
            detected: detectedName,
            expected: platformName,
          });
          setError(msg);
          setErrorInfo({
            kind: "wrong_platform",
            hint: "",
            canRetry: false,
            lastAction: action,
          });
          setAnnouncement(msg);
        } else {
          setWrongPlatform(null);
          const msg = tRef.current("downloader.errors.invalidUrl", {
            platform: platformName,
          });
          setError(msg);
          setErrorInfo({
            kind: "invalid",
            hint: rule
              ? tRef.current("downloader.errors.invalidUrlHint", { rule })
              : "",
            canRetry: false,
            lastAction: action,
          });
          setAnnouncement(msg);
        }
        return null;
      }

      setWrongPlatform(null);
      setError("");
      setErrorInfo(null);
      return cleaned;
    },
    [platform, platformName, rule]
  );

  const loadPreview = useCallback(
    async (rawValue, { autoFromPaste = false } = {}) => {
      const cleaned = extractUrl(rawValue);
      const nextUrl = cleaned || (rawValue || "").trim();

      // Immediately cancel stale work & clear stale video data in the same transition
      cancelActive();
      setUrl(nextUrl);
      setQuality("best");
      setPreview(null);
      setResult(null);
      setNotice("");
      resetCopy();

      const validUrl = validateForPlatform(rawValue, "preview");
      if (!validUrl) {
        setPhase("idle");
        setPasteAck("");
        inputRef.current?.focus();
        return;
      }

      const seq = ++previewSeqRef.current;
      const controller = new AbortController();
      let timedOut = false;
      requestRef.current = controller;
      startedAtRef.current = Date.now();

      setPhase("preview");
      setPasteAck(
        autoFromPaste
          ? tRef.current("downloader.pasteAckLoading", {
              platform: platformName,
            })
          : ""
      );
      progressStoreRef.current.set(
        {
          active: true,
          mode: "preview",
          stage: "fetching",
          stageLabel: tRef.current("downloader.previewBusyTitle", {
            platform: platformName,
          }),
          progress: null,
          speed: "",
          eta: "",
          startedAt: startedAtRef.current,
        },
        true
      );
      setAnnouncement(
        tRef.current("downloader.a11y.pasteReceived", {
          platform: platformName,
        })
      );

      previewTimerRef.current = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, PREVIEW_TIMEOUT_MS);

      try {
        const res = await fetch(`${API_BASE}/${platform}/preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: validUrl }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));

        // Guard against stale response arriving after a newer paste/request
        if (previewSeqRef.current !== seq) return;

        if (!res.ok) {
          const err = new Error(
            data.error || tRef.current("downloader.errors.previewFallback")
          );
          err.isServerError = true;
          throw err;
        }

        const thumbProxy = data.thumbnail
          ? `${API_BASE}/thumbnail?url=${encodeURIComponent(data.thumbnail)}`
          : "";
        const nextPreview = {
          platform: data.platform || platform,
          id: data.id || "",
          title: data.title || `Video ${platformName}`,
          uploader: data.uploader || "",
          image: thumbProxy,
          duration: data.duration ?? null,
          width: data.width ?? null,
          height: data.height ?? null,
          fps: data.fps ?? null,
          filesize: data.filesize ?? null,
          qualities: Array.isArray(data.qualities) ? data.qualities : [],
          vcodec: data.vcodec || "",
          hdr: Boolean(data.hdr),
          qualityDetails: Array.isArray(data.qualityDetails)
            ? data.qualityDetails
            : [],
          audioAvailable: Boolean(data.audioAvailable),
          sourceUrl: validUrl,
          webpageUrl: data.webpageUrl || validUrl,
        };
        setPreview(nextPreview);
        setQuality("best");
        setPasteAck("");
        setAnnouncement(
          tRef.current("downloader.a11y.previewReady", {
            title: nextPreview.title,
            platform: platformName,
          })
        );
      } catch (err) {
        // Strict sequence guard even inside catch (late errors cannot overwrite current video)
        if (previewSeqRef.current !== seq) return;

        setPasteAck("");
        if (timedOut) {
          const msg = tRef.current("downloader.errors.timeout");
          setError(msg);
          setErrorInfo({
            kind: "timeout",
            hint: tRef.current("downloader.errors.serverHint"),
            canRetry: true,
            lastAction: "preview",
          });
          setAnnouncement(msg);
        } else if (!controller.signal.aborted) {
          const msg = err?.message || "";
          const isNetwork =
            !err?.isServerError &&
            (!msg ||
              /failed to fetch|networkerror|load failed|fetch failed/i.test(
                msg
              ));
          if (isNetwork) {
            onServerIssueRef.current?.();
            const netMsg = tRef.current("downloader.errors.network");
            setError(netMsg);
            setErrorInfo({
              kind: "network",
              hint: tRef.current("downloader.errors.networkHint"),
              canRetry: true,
              lastAction: "preview",
            });
            setAnnouncement(netMsg);
          } else {
            const srvMsg =
              msg || tRef.current("downloader.errors.previewDefault");
            setError(srvMsg);
            setErrorInfo({
              kind: "server",
              hint: tRef.current("downloader.errors.serverHint"),
              canRetry: true,
              lastAction: "preview",
            });
            setAnnouncement(srvMsg);
          }
        }
      } finally {
        // Strict sequence guard in finally so an old request NEVER clears a newer request's busy state
        if (previewSeqRef.current === seq) {
          if (previewTimerRef.current) {
            clearTimeout(previewTimerRef.current);
            previewTimerRef.current = null;
          }
          if (requestRef.current === controller) {
            requestRef.current = null;
          }
          progressStoreRef.current.reset();
          setPhase("idle");
        }
      }
    },
    [platform, platformName, cancelActive, validateForPlatform]
  );

  // Instant paste acknowledgment + auto-preview for valid links
  const handlePasteText = useCallback(
    (rawText) => {
      const trimmed = (rawText || "").trim();
      if (!trimmed) return;
      const cleaned = extractUrl(trimmed);
      if (cleaned && isValidPlatformUrl(platform, cleaned)) {
        loadPreview(cleaned, { autoFromPaste: true });
        return;
      }
      // Invalid or wrong-platform link: immediately clear stale video and validate in place
      cancelActive();
      setUrl(cleaned || trimmed);
      setQuality("best");
      setPhase("idle");
      setPasteAck("");
      setPreview(null);
      setResult(null);
      setNotice("");
      resetCopy();
      validateForPlatform(trimmed, "preview");
    },
    [platform, loadPreview, cancelActive, validateForPlatform, resetCopy]
  );

  const download = useCallback(
    (overrideQuality, overrideUrl) => {
      const targetQuality = overrideQuality || quality || "best";
      const sourceUrl = overrideUrl !== undefined ? overrideUrl : url;

      // Synchronous duplicate-click / rapid-tap guard
      if (downloadLockRef.current && overrideUrl === undefined) {
        return;
      }

      if (overrideUrl !== undefined) {
        cancelActive();
        setUrl(overrideUrl);
        if (
          previewRef.current &&
          normalizeRecentUrl(previewRef.current.sourceUrl || "") !==
            normalizeRecentUrl(overrideUrl) &&
          normalizeRecentUrl(previewRef.current.webpageUrl || "") !==
            normalizeRecentUrl(overrideUrl)
        ) {
          setPreview(null);
        }
      }

      const validUrl = validateForPlatform(sourceUrl, "download");
      if (!validUrl) {
        inputRef.current?.focus();
        return;
      }

      // Abort any in-flight preview cleanly before starting download
      if (requestRef.current) {
        previewSeqRef.current += 1;
        if (previewTimerRef.current) {
          clearTimeout(previewTimerRef.current);
          previewTimerRef.current = null;
        }
        requestRef.current.abort();
        requestRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.close();
        streamRef.current = null;
      }
      clearSseWatchdog();

      downloadLockRef.current = true;
      const dlSeq = ++downloadSeqRef.current;
      startedAtRef.current = Date.now();

      setPasteAck("");
      setError("");
      setErrorInfo(null);
      setWrongPlatform(null);
      setNotice("");
      setResult(null);
      setPhase("download");

      const queuedLabel = tRef.current("downloader.stages.queued");
      progressStoreRef.current.set(
        {
          active: true,
          mode: "download",
          stage: "queued",
          stageLabel: queuedLabel,
          progress: 0,
          speed: "",
          eta: "",
          startedAt: startedAtRef.current,
        },
        true
      );
      setAnnouncement(tRef.current("downloader.a11y.downloadStarted"));

      let source;
      let finished = false;
      let lastAnnouncedStage = "queued";

      function closeStream() {
        finished = true;
        clearSseWatchdog();
        source?.close();
        if (streamRef.current === source) {
          streamRef.current = null;
        }
        if (downloadSeqRef.current === dlSeq) {
          downloadLockRef.current = false;
          progressStoreRef.current.reset();
          setPhase("idle");
        }
      }

      function armWatchdog() {
        clearSseWatchdog();
        sseWatchdogRef.current = setTimeout(() => {
          if (downloadSeqRef.current !== dlSeq || finished) return;
          closeStream();
          const msg = tRef.current("downloader.errors.streamStalled");
          setError(msg);
          setErrorInfo({
            kind: "timeout",
            hint: tRef.current("downloader.errors.networkHint"),
            canRetry: true,
            lastAction: "download",
          });
          setAnnouncement(msg);
        }, SSE_IDLE_TIMEOUT_MS);
      }

      try {
        const compatQuery =
          platform === "youtube" && targetQuality !== "mp3"
            ? `&compat=${encodeURIComponent(compatMode)}`
            : "";
        const streamUrl = `${API_BASE}/${platform}/download/stream?url=${encodeURIComponent(
          validUrl
        )}&quality=${encodeURIComponent(targetQuality)}${compatQuery}`;
        source = new EventSource(streamUrl);
        streamRef.current = source;
        armWatchdog();

        source.onmessage = (event) => {
          if (downloadSeqRef.current !== dlSeq || finished) return;
          armWatchdog();

          let msg;
          try {
            msg = JSON.parse(event.data);
          } catch {
            return;
          }

          if (msg.type === "stage") {
            const st = msg.stage || "";
            const stageKey = `downloader.stages.${st}`;
            const localized = tRef.current(stageKey);
            const label =
              localized !== stageKey
                ? localized
                : tRef.current("downloader.stages.fallback");
            progressStoreRef.current.set(
              { stage: st, stageLabel: label },
              true
            );
            // Announce only major milestone transitions, never spam progress ticks
            if (
              st &&
              st !== lastAnnouncedStage &&
              ["cleaning", "processing", "transcoding"].includes(st)
            ) {
              lastAnnouncedStage = st;
              setAnnouncement(label);
            }
          } else if (msg.type === "progress") {
            const patch = {};
            if (
              typeof msg.percent === "number" &&
              Number.isFinite(msg.percent)
            ) {
              patch.progress = Math.max(0, Math.min(100, msg.percent));
            }
            if (msg.speed) patch.speed = msg.speed;
            if (msg.eta) patch.eta = msg.eta;
            progressStoreRef.current.set(patch, false);
          } else if (msg.type === "done") {
            const durationSec = Math.max(
              1,
              Math.round((Date.now() - startedAtRef.current) / 1000)
            );
            progressStoreRef.current.set(
              {
                progress: 100,
                stage: "done",
                stageLabel: tRef.current("downloader.stages.done"),
              },
              true
            );
            closeStream();

            const href = msg.downloadUrl?.startsWith("http")
              ? msg.downloadUrl
              : `${API_ORIGIN}${msg.downloadUrl}`;
            const fileName = msg.filename || `${platform}-video.mp4`;
            setResult({
              href,
              file: fileName,
              size: msg.size ?? null,
              quality: targetQuality,
              elapsedSec: durationSec,
              browserTriggered: true,
              codec: msg.codec || "",
              transcoded: Boolean(msg.transcoded),
            });

            // Record into browser-local recent history strictly when file is confirmed ready
            try {
              const currentPreview = previewRef.current;
              const targetNorm = normalizeRecentUrl(validUrl);
              const previewMatches =
                currentPreview?.title &&
                (normalizeRecentUrl(currentPreview.sourceUrl || "") ===
                  targetNorm ||
                  normalizeRecentUrl(currentPreview.webpageUrl || "") ===
                    targetNorm);
              const matchedTitle = previewMatches
                ? currentPreview.title.trim()
                : "";
              addRecentItem({
                url: validUrl,
                platform,
                title: matchedTitle,
                readyAt: Date.now(),
              });
            } catch {
              /* Never let localStorage issues interrupt the main download flow. */
            }

            // Direct browser download stream (/api/files/{id}) — never buffers video in JS memory
            const anchor = document.createElement("a");
            anchor.href = href;
            anchor.download = fileName;
            anchor.rel = "noopener";
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();

            setNotice(tRef.current("downloader.notices.ready"));
            setAnnouncement(tRef.current("downloader.a11y.fileReady"));
          } else if (msg.type === "error") {
            closeStream();
            const errMsg =
              msg.message || tRef.current("downloader.errors.serverFallback");
            setError(errMsg);
            setErrorInfo({
              kind: "server",
              hint: tRef.current("downloader.errors.serverHint"),
              canRetry: true,
              lastAction: "download",
            });
            setAnnouncement(errMsg);
          }
        };

        source.onerror = () => {
          if (downloadSeqRef.current !== dlSeq || finished) return;
          // Close immediately so EventSource never auto-reconnects into a duplicate download job
          closeStream();
          onServerIssueRef.current?.();
          const lostMsg = tRef.current("downloader.errors.streamLost");
          setError(lostMsg);
          setErrorInfo({
            kind: "network",
            hint: tRef.current("downloader.errors.networkHint"),
            canRetry: true,
            lastAction: "download",
          });
          setAnnouncement(lostMsg);
        };
      } catch {
        closeStream();
        const openMsg = tRef.current("downloader.errors.streamOpenFailed");
        setError(openMsg);
        setErrorInfo({
          kind: "network",
          hint: tRef.current("downloader.errors.networkHint"),
          canRetry: true,
          lastAction: "download",
        });
        setAnnouncement(openMsg);
      }
    },
    [
      platform,
      quality,
      compatMode,
      url,
      validateForPlatform,
      cancelActive,
      clearSseWatchdog,
    ]
  );

  // Recent "Tải lại" routes through the exact same link & format validation flow using original source URL
  const loadFromRecent = useCallback(
    (sourceUrl) => {
      if (!sourceUrl) return;
      loadPreview(sourceUrl, { autoFromPaste: true });
    },
    [loadPreview]
  );

  const retryLastAction = useCallback(() => {
    if (errorInfo?.lastAction === "preview") {
      loadPreview(url);
    } else {
      download();
    }
  }, [errorInfo, loadPreview, download, url]);

  const recentUrlFromState = state?.recentUrl || state?.autoDownloadUrl || "";
  const recentNonce = state?.nonce ?? null;

  useEffect(() => {
    if (
      recentUrlFromState &&
      recentNonce !== null &&
      handledRecentNonceRef.current !== recentNonce
    ) {
      handledRecentNonceRef.current = recentNonce;
      loadPreview(recentUrlFromState, { autoFromPaste: true });
      return cancelActive;
    }
    const shared = new URLSearchParams(search).get("url");
    if (shared) {
      loadPreview(shared, { autoFromPaste: true });
    } else if (!recentUrlFromState) {
      reset("");
    }
    return cancelActive;
  }, [
    search,
    recentUrlFromState,
    recentNonce,
    loadPreview,
    reset,
    cancelActive,
  ]);

  const paste = useCallback(async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) {
        handlePasteText(text);
      } else {
        setError(tRef.current("downloader.errors.clipboardEmpty"));
        setErrorInfo({
          kind: "empty",
          hint: "",
          canRetry: false,
          lastAction: "download",
        });
      }
    } catch {
      setError(tRef.current("downloader.errors.clipboardDenied"));
      setErrorInfo({
        kind: "empty",
        hint: "",
        canRetry: false,
        lastAction: "download",
      });
    }
    inputRef.current?.focus();
  }, [handlePasteText]);

  const copy = useCallback(async () => {
    const toCopy = preview?.webpageUrl || url;
    if (!toCopy) return;
    const ok = await copyToClipboard(toCopy, "source");
    if (ok) {
      setError("");
      setErrorInfo(null);
      setNotice(tRef.current("downloader.notices.copied"));
    } else {
      setError(tRef.current("downloader.errors.copyDenied"));
    }
  }, [preview, url, copyToClipboard]);

  return {
    url,
    quality,
    setQuality,
    compatMode,
    setCompatMode,
    phase,
    busy,
    pasteAck,
    preview,
    result,
    error,
    errorInfo,
    wrongPlatform,
    notice,
    copied,
    announcement,
    progressStore: progressStoreRef.current,
    inputRef,
    reset,
    handleUrlChange,
    handlePasteText,
    clearResultOnly,
    loadPreview,
    loadFromRecent,
    download,
    cancelDownload,
    retryLastAction,
    paste,
    copy,
  };
}
