import { useCallback, useEffect, useRef, useState } from "react";
import { FaFacebook } from "react-icons/fa";
import { useLocation } from "react-router-dom";
import DownloaderShell from "../DownloaderShell/DownloaderShell";

const { hostname, protocol } = window.location;
const local =
  /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(
    hostname
  );
const API_BASE = (
  process.env.REACT_APP_API_BASE ||
  (local ? `${protocol}//${hostname}:8081/api` : "/api")
).replace(/\/$/, "");

function isValidFacebookUrl(input) {
  try {
    const cleaned = decodeURIComponent(input.trim());
    const urlObj = new URL(cleaned);
    if (!["http:", "https:"].includes(urlObj.protocol)) return false;
    return (
      urlObj.hostname.includes("facebook.com") ||
      urlObj.hostname.includes("fb.watch") ||
      urlObj.hostname.includes("fb.com")
    );
  } catch {
    return false;
  }
}

export default function FacebookDownloader() {
  const { search } = useLocation();
  const [url, setUrl] = useState("");
  const [phase, setPhase] = useState("idle");
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const requestRef = useRef(null);
  const sseRef = useRef(null);
  const inputRef = useRef(null);
  const busy = phase !== "idle";

  const cancel = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    sseRef.current?.close();
    sseRef.current = null;
  }, []);

  const reset = useCallback(
    (value) => {
      cancel();
      setUrl(value);
      setPreview(null);
      setResult(null);
      setError("");
      setNotice("");
      setProgress(null);
      setCopied(false);
      setPhase("idle");
    },
    [cancel]
  );

  const handlePreview = useCallback(
    async (inputUrl) => {
      const target = (inputUrl ?? "").trim();
      reset(target);
      if (!target || !isValidFacebookUrl(target)) {
        setError("Vui lòng nhập đúng liên kết video từ facebook.com hoặc fb.watch.");
        return;
      }

      const controller = new AbortController();
      requestRef.current = controller;
      setPhase("preview");

      try {
        const res = await fetch(`${API_BASE}/preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: target }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok || !data.videoUrl) {
          throw new Error(data.error || "Không lấy được bản xem trước video.");
        }
        if (!controller.signal.aborted) {
          setPreview({
            title: data.title || "Video Facebook",
            video: data.videoUrl,
          });
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError("Lỗi: " + (err.message || "Không lấy được video."));
        }
      } finally {
        if (requestRef.current === controller) {
          requestRef.current = null;
          setPhase("idle");
        }
      }
    },
    [reset]
  );

  const handleDownload = useCallback(() => {
    const target = url.trim();
    if (!isValidFacebookUrl(target)) {
      setError("Vui lòng nhập đúng liên kết video từ facebook.com hoặc fb.watch.");
      inputRef.current?.focus();
      return;
    }
    if (sseRef.current) return;

    setError("");
    setNotice("");
    setResult(null);
    setProgress(0);
    setPhase("download");

    const sanitizedTitle = (preview?.title || "")
      .replace(/[<>:"/\\|?*]/g, "")
      .replace(/\s+/g, "_")
      .trim();

    let source;
    function finish() {
      source?.close();
      sseRef.current = null;
      setPhase("idle");
    }

    try {
      source = new EventSource(
        `${API_BASE}/download/stream?url=${encodeURIComponent(
          target
        )}&title=${encodeURIComponent(sanitizedTitle)}`
      );
      sseRef.current = source;

      source.onmessage = (e) => {
        if (sseRef.current !== source) return;
        const msg = e.data;
        if (msg.startsWith("PROGRESS_")) {
          const percent = parseFloat(msg.replace("PROGRESS_", ""));
          if (Number.isFinite(percent)) {
            setProgress(Math.max(0, Math.min(100, percent)));
          }
        } else if (msg.startsWith("DONE_")) {
          const fileName = msg.replace("DONE_", "");
          setProgress(100);
          finish();
          const href = `${API_BASE}/download?filename=${encodeURIComponent(
            fileName
          )}`;
          const downloadName = sanitizedTitle
            ? `${sanitizedTitle}.mp4`
            : fileName;
          setResult({ href, file: downloadName });
          const tempLink = document.createElement("a");
          tempLink.href = href;
          tempLink.download = downloadName;
          tempLink.target = "_blank";
          tempLink.rel = "noopener";
          document.body.appendChild(tempLink);
          tempLink.click();
          tempLink.remove();
          setNotice(
            "Tải video thành công! Nếu trình duyệt chưa tự lưu, hãy bấm Lưu tệp về máy."
          );
        } else if (msg.startsWith("ERROR_")) {
          finish();
          setError(msg.replace("ERROR_", "") || "Máy chủ chưa xử lý được video.");
        }
      };

      source.onerror = () => {
        if (sseRef.current !== source) return;
        finish();
        setError("Mất kết nối với máy chủ. Bấm Tải video để thử lại.");
      };
    } catch {
      finish();
      setError("Không mở được kết nối tải video.");
    }
  }, [url, preview]);

  useEffect(() => {
    const params = new URLSearchParams(search);
    const shared = params.get("url");
    if (shared) {
      handlePreview(shared);
    } else {
      reset("");
    }
    return cancel;
  }, [search, handlePreview, reset, cancel]);

  async function paste() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) reset(text);
      else setError("Bộ nhớ tạm đang trống.");
    } catch {
      setError("Hãy dán trực tiếp liên kết vào ô nhập.");
    }
    inputRef.current?.focus();
  }

  async function copy() {
    const toCopy = preview?.video || url;
    if (!toCopy) return;
    try {
      await navigator.clipboard.writeText(toCopy);
      setError("");
      setCopied(true);
      setNotice("Đã sao chép liên kết video.");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Trình duyệt chưa cho phép sao chép.");
    }
  }

  return (
    <DownloaderShell
      platformId="facebook"
      platformName="Facebook"
      icon={FaFacebook}
      title="Tải video Facebook"
      subtitle="Hỗ trợ video công khai, Facebook Watch và Reels từ facebook.com hoặc fb.watch."
      placeholder="https://www.facebook.com/watch?v=... hoặc https://fb.watch/..."
      tip="Chỉ hỗ trợ video công khai. Nhấn dấu ba chấm hoặc nút Chia sẻ → Sao chép liên kết để dán vào đây."
      url={url}
      inputRef={inputRef}
      busy={busy}
      phase={phase}
      progress={progress}
      error={error}
      notice={notice}
      result={result}
      preview={preview}
      copied={copied}
      onUrlChange={reset}
      onPaste={paste}
      onClear={() => {
        reset("");
        inputRef.current?.focus();
      }}
      onDownload={handleDownload}
      onPreview={() => handlePreview(url)}
      onReset={() => {
        reset("");
        inputRef.current?.focus();
      }}
      onCopy={copy}
      onVideoError={() =>
        setError("Không phát được bản xem trước. Bạn vẫn có thể bấm Tải video.")
      }
    />
  );
}
