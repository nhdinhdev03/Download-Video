import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useI18n } from "../i18n/I18nContext";
import { API_BASE, API_ORIGIN } from "../utils/api";
import {
  detectPlatform,
  extractUrl,
  isValidPlatformUrl,
  PLATFORM_LABELS,
} from "../utils/validateUrl";

export function useDownloader(platform) {
  const { search } = useLocation();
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
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [wrongPlatform, setWrongPlatform] = useState(null);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const requestRef = useRef(null);
  const streamRef = useRef(null);
  const inputRef = useRef(null);
  const copyTimerRef = useRef(null);
  const tRef = useRef(t);
  tRef.current = t;

  const busy = phase !== "idle";

  const friendlyFetchError = useCallback((err, fallback) => {
    const msg = err?.message || "";
    if (
      !msg ||
      /failed to fetch|networkerror|load failed|fetch failed/i.test(msg)
    ) {
      return tRef.current("downloader.errors.network");
    }
    return msg || fallback;
  }, []);

  const cancelActive = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    streamRef.current?.close();
    streamRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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
      setPreview(null);
      setResult(null);
      setError("");
      setWrongPlatform(null);
      setNotice("");
      setCopied(false);
    },
    [cancelActive]
  );

  const cancelDownload = useCallback(() => {
    cancelActive();
    setPhase("idle");
    setStage("");
    setStageLabel("");
    setProgress(null);
    setSpeed("");
    setEta("");
    setNotice(tRef.current("downloader.notices.cancelled"));
  }, [cancelActive]);

  const validateForPlatform = useCallback(
    (rawValue) => {
      const cleaned = extractUrl(rawValue);
      if (!cleaned) {
        setWrongPlatform(null);
        setError(
          tRef.current("downloader.errors.invalidUrl", {
            platform: platformName,
          })
        );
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
        } else {
          setWrongPlatform(null);
          setError(
            tRef.current("downloader.errors.invalidUrl", {
              platform: platformName,
            })
          );
        }
        return null;
      }
      setWrongPlatform(null);
      return cleaned;
    },
    [platform, platformName]
  );

  const loadPreview = useCallback(
    async (rawValue) => {
      const cleaned = extractUrl(rawValue);
      reset(cleaned || (rawValue || "").trim());

      const validUrl = validateForPlatform(rawValue);
      if (!validUrl) {
        return;
      }

      const controller = new AbortController();
      requestRef.current = controller;
      setPhase("preview");

      try {
        const res = await fetch(`${API_BASE}/${platform}/preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: validUrl }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data.error || tRef.current("downloader.errors.previewFallback")
          );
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
            webpageUrl: data.webpageUrl || validUrl,
          });
          setQuality("best");
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            friendlyFetchError(
              err,
              tRef.current("downloader.errors.previewDefault")
            )
          );
        }
      } finally {
        if (requestRef.current === controller) {
          requestRef.current = null;
          setPhase("idle");
        }
      }
    },
    [platform, platformName, reset, validateForPlatform, friendlyFetchError]
  );

  const download = useCallback(
    (overrideQuality) => {
      const targetQuality = overrideQuality || quality || "best";
      const validUrl = validateForPlatform(url);
      if (!validUrl) {
        inputRef.current?.focus();
        return;
      }
      if (streamRef.current) return;

      setError("");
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
            setProgress(100);
            setStage("done");
            setStageLabel(tRef.current("downloader.stages.done"));
            closeStream();
            const href = msg.downloadUrl?.startsWith("http")
              ? msg.downloadUrl
              : `${API_ORIGIN}${msg.downloadUrl}`;
            const fileName = msg.filename || `${platform}-video.mp4`;
            setResult({ href, file: fileName, size: msg.size ?? null });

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
          }
        };

        source.onerror = () => {
          if (streamRef.current !== source || finished) return;
          closeStream();
          setStage("");
          setError(tRef.current("downloader.errors.streamLost"));
        };
      } catch {
        closeStream();
        setStage("");
        setError(tRef.current("downloader.errors.streamOpenFailed"));
      }
    },
    [platform, quality, url, validateForPlatform]
  );

  // Auto-handle ?url=... passed from Home quick-paste bar or cross-platform redirect
  useEffect(() => {
    const shared = new URLSearchParams(search).get("url");
    if (shared) {
      loadPreview(shared);
    } else {
      reset("");
    }
    return cancelActive;
  }, [search, loadPreview, reset, cancelActive]);

  const paste = useCallback(async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) {
        reset(extractUrl(text) || text);
      } else {
        setError(tRef.current("downloader.errors.clipboardEmpty"));
      }
    } catch {
      setError(tRef.current("downloader.errors.clipboardDenied"));
    }
    inputRef.current?.focus();
  }, [reset]);

  const copy = useCallback(async () => {
    const toCopy = preview?.webpageUrl || url;
    if (!toCopy) return;
    try {
      await navigator.clipboard.writeText(toCopy);
      setError("");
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
    preview,
    result,
    error,
    wrongPlatform,
    notice,
    copied,
    inputRef,
    reset,
    loadPreview,
    download,
    cancelDownload,
    paste,
    copy,
  };
}
