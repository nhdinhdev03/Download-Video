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

const PREVIEW_TIMEOUT_MS = 45000;

export function useDownloader(platform, options = {}) {
  const { rule = "", onServerIssue } = options;
  const { search, state } = useLocation();
  const { t } = useI18n();
  const platformName = PLATFORM_LABELS[platform] || platform;

  const [url, setUrl] = useState("");
  const [quality, setQuality] = useState("best");
  const [phase, setPhase] = useState("idle");
  const [stage, setStage] = useState("");
  const [stageLabel, setStageLabel] = useState("");
  const [progress, setProgress] = useState(null);
  const [speed, setSpeed] = useState("");
  const [eta, setEta] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [errorInfo, setErrorInfo] = useState(null);
  const [wrongPlatform, setWrongPlatform] = useState(null);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const requestRef = useRef(null);
  const previewTimerRef = useRef(null);
  const streamRef = useRef(null);
  const inputRef = useRef(null);
  const copyTimerRef = useRef(null);
  const startedAtRef = useRef(0);
  const previewRef = useRef(null);
  previewRef.current = preview;
  const handledAutoNonceRef = useRef(null);
  const tRef = useRef(t);
  tRef.current = t;
  const onServerIssueRef = useRef(onServerIssue);
  onServerIssueRef.current = onServerIssue;

  const busy = phase !== "idle";

  // Live elapsed timer while previewing or downloading so the UI never looks frozen
  useEffect(() => {
    if (!busy) return undefined;
    startedAtRef.current = Date.now();
    setElapsedSec(0);
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [busy]);

  const cancelActive = useCallback(() => {
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    requestRef.current?.abort();
    requestRef.current = null;
    streamRef.current?.close();
    streamRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cancelActive();
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, [cancelActive]);

  const reset = useCallback(
    (nextUrl = "") => {
      cancelActive();
      setUrl(nextUrl);
      setQuality("best");
      setPhase("idle");
      setStage("");
      setStageLabel("");
      setProgress(null);
      setSpeed("");
      setEta("");
      setElapsedSec(0);
      setPreview(null);
      setResult(null);
      setError("");
      setErrorInfo(null);
      setWrongPlatform(null);
      setNotice("");
      setCopied(false);
    },
    [cancelActive]
  );

  const clearResultOnly = useCallback(() => {
    setResult(null);
    setNotice("");
    setError("");
    setErrorInfo(null);
  }, []);

  const cancelDownload = useCallback(() => {
    cancelActive();
    setPhase("idle");
    setStage("");
    setStageLabel("");
    setProgress(null);
    setSpeed("");
    setEta("");
    setError("");
    setErrorInfo(null);
    setNotice(tRef.current("downloader.notices.cancelled"));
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
          setError(
            tRef.current("downloader.errors.wrongPlatform", {
              detected: detectedName,
              expected: platformName,
            })
          );
          setErrorInfo({
            kind: "wrong_platform",
            hint: "",
            canRetry: false,
            lastAction: action,
          });
        } else {
          setWrongPlatform(null);
          setError(
            tRef.current("downloader.errors.invalidUrl", {
              platform: platformName,
            })
          );
          setErrorInfo({
            kind: "invalid",
            hint: rule
              ? tRef.current("downloader.errors.invalidUrlHint", { rule })
              : "",
            canRetry: false,
            lastAction: action,
          });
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
    async (rawValue) => {
      const cleaned = extractUrl(rawValue);
      reset(cleaned || (rawValue || "").trim());

      const validUrl = validateForPlatform(rawValue, "preview");
      if (!validUrl) {
        inputRef.current?.focus();
        return;
      }

      const controller = new AbortController();
      let timedOut = false;
      requestRef.current = controller;
      setPhase("preview");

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
        if (!res.ok) {
          const err = new Error(
            data.error || tRef.current("downloader.errors.previewFallback")
          );
          err.isServerError = true;
          throw err;
        }
        if (!controller.signal.aborted) {
          const thumbProxy = data.thumbnail
            ? `${API_BASE}/thumbnail?url=${encodeURIComponent(data.thumbnail)}`
            : "";
          setPreview({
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
            audioAvailable: Boolean(data.audioAvailable),
            sourceUrl: validUrl,
            webpageUrl: data.webpageUrl || validUrl,
          });
          setQuality("best");
        }
      } catch (err) {
        if (timedOut) {
          setError(tRef.current("downloader.errors.timeout"));
          setErrorInfo({
            kind: "timeout",
            hint: tRef.current("downloader.errors.serverHint"),
            canRetry: true,
            lastAction: "preview",
          });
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
            setError(tRef.current("downloader.errors.network"));
            setErrorInfo({
              kind: "network",
              hint: tRef.current("downloader.errors.networkHint"),
              canRetry: true,
              lastAction: "preview",
            });
          } else {
            setError(msg || tRef.current("downloader.errors.previewDefault"));
            setErrorInfo({
              kind: "server",
              hint: tRef.current("downloader.errors.serverHint"),
              canRetry: true,
              lastAction: "preview",
            });
          }
        }
      } finally {
        if (previewTimerRef.current) {
          clearTimeout(previewTimerRef.current);
          previewTimerRef.current = null;
        }
        if (requestRef.current === controller) {
          requestRef.current = null;
          setPhase("idle");
        }
      }
    },
    [platform, platformName, reset, validateForPlatform]
  );

  const download = useCallback(
    (overrideQuality, overrideUrl) => {
      const targetQuality = overrideQuality || quality || "best";
      const sourceUrl = overrideUrl !== undefined ? overrideUrl : url;
      if (overrideUrl !== undefined) {
        cancelActive();
        setUrl(overrideUrl);
        if (
          previewRef.current &&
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
      if (streamRef.current) return;

      setError("");
      setErrorInfo(null);
      setWrongPlatform(null);
      setNotice("");
      setResult(null);
      setProgress(0);
      setSpeed("");
      setEta("");
      setStage("queued");
      setStageLabel(tRef.current("downloader.stages.queued"));
      setPhase("download");

      let source;
      let finished = false;

      function closeStream() {
        finished = true;
        source?.close();
        if (streamRef.current === source) {
          streamRef.current = null;
        }
        setPhase("idle");
      }

      try {
        const streamUrl = `${API_BASE}/${platform}/download/stream?url=${encodeURIComponent(
          validUrl
        )}&quality=${encodeURIComponent(targetQuality)}`;
        source = new EventSource(streamUrl);
        streamRef.current = source;

        source.onmessage = (event) => {
          if (streamRef.current !== source || finished) return;
          let msg;
          try {
            msg = JSON.parse(event.data);
          } catch {
            return;
          }

          if (msg.type === "stage") {
            const st = msg.stage || "";
            setStage(st);
            const stageKey = `downloader.stages.${st}`;
            const localized = tRef.current(stageKey);
            setStageLabel(
              localized !== stageKey
                ? localized
                : tRef.current("downloader.stages.fallback")
            );
          } else if (msg.type === "progress") {
            if (
              typeof msg.percent === "number" &&
              Number.isFinite(msg.percent)
            ) {
              setProgress(Math.max(0, Math.min(100, msg.percent)));
            }
            if (msg.speed) setSpeed(msg.speed);
            if (msg.eta) setEta(msg.eta);
          } else if (msg.type === "done") {
            const durationSec = Math.max(
              1,
              Math.round((Date.now() - startedAtRef.current) / 1000)
            );
            setProgress(100);
            setStage("done");
            setStageLabel(tRef.current("downloader.stages.done"));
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
            });

            // Record into browser-local recent history strictly when video is confirmed ready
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

            const anchor = document.createElement("a");
            anchor.href = href;
            anchor.download = fileName;
            anchor.rel = "noopener";
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();

            setNotice(tRef.current("downloader.notices.ready"));
          } else if (msg.type === "error") {
            closeStream();
            setStage("");
            setError(
              msg.message || tRef.current("downloader.errors.serverFallback")
            );
            setErrorInfo({
              kind: "server",
              hint: tRef.current("downloader.errors.serverHint"),
              canRetry: true,
              lastAction: "download",
            });
          }
        };

        source.onerror = () => {
          if (streamRef.current !== source || finished) return;
          closeStream();
          setStage("");
          onServerIssueRef.current?.();
          setError(tRef.current("downloader.errors.streamLost"));
          setErrorInfo({
            kind: "network",
            hint: tRef.current("downloader.errors.networkHint"),
            canRetry: true,
            lastAction: "download",
          });
        };
      } catch {
        closeStream();
        setStage("");
        setError(tRef.current("downloader.errors.streamOpenFailed"));
        setErrorInfo({
          kind: "network",
          hint: tRef.current("downloader.errors.networkHint"),
          canRetry: true,
          lastAction: "download",
        });
      }
    },
    [platform, quality, url, validateForPlatform, cancelActive]
  );

  const retryLastAction = useCallback(() => {
    if (errorInfo?.lastAction === "preview") {
      loadPreview(url);
    } else {
      download();
    }
  }, [errorInfo, loadPreview, download, url]);

  const downloadRef = useRef(download);
  downloadRef.current = download;

  const autoDownloadUrl = state?.autoDownloadUrl || "";
  const autoDownloadNonce = state?.nonce ?? null;

  // Auto-handle ?url=... (preview) or location.state.autoDownloadUrl (re-download from Recent)
  useEffect(() => {
    if (
      autoDownloadUrl &&
      autoDownloadNonce !== null &&
      handledAutoNonceRef.current !== autoDownloadNonce
    ) {
      handledAutoNonceRef.current = autoDownloadNonce;
      downloadRef.current("best", autoDownloadUrl);
      return cancelActive;
    }
    const shared = new URLSearchParams(search).get("url");
    if (shared) {
      loadPreview(shared);
    } else if (!autoDownloadUrl) {
      reset("");
    }
    return cancelActive;
  }, [
    search,
    autoDownloadUrl,
    autoDownloadNonce,
    loadPreview,
    reset,
    cancelActive,
  ]);

  const paste = useCallback(async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) {
        reset(extractUrl(text) || text);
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
  }, [reset]);

  const copy = useCallback(async () => {
    const toCopy = preview?.webpageUrl || url;
    if (!toCopy) return;
    try {
      await navigator.clipboard.writeText(toCopy);
      setError("");
      setErrorInfo(null);
      setCopied(true);
      setNotice(tRef.current("downloader.notices.copied"));
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      setError(tRef.current("downloader.errors.copyDenied"));
    }
  }, [preview, url]);

  return {
    url,
    quality,
    setQuality,
    phase,
    busy,
    stage,
    stageLabel,
    progress,
    speed,
    eta,
    elapsedSec,
    preview,
    result,
    error,
    errorInfo,
    wrongPlatform,
    notice,
    copied,
    inputRef,
    reset,
    clearResultOnly,
    loadPreview,
    download,
    cancelDownload,
    retryLastAction,
    paste,
    copy,
  };
}
