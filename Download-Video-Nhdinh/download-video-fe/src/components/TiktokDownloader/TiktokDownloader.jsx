import { useCallback, useEffect, useRef, useState } from "react";
import { FaTiktok } from "react-icons/fa";
import { useLocation } from "react-router-dom";
import DownloaderShell from "../DownloaderShell/DownloaderShell";

const { hostname, protocol } = window.location;
const local =
  /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(
    hostname
  );
const base = (
  process.env.REACT_APP_API_BASE ||
  (local ? protocol + "//" + hostname + ":8081/api/tiktok" : "/api/tiktok")
).replace(/\/$/, "");

function webUrl(value, tiktokOnly = false) {
  try {
    const parsed = new URL(value);
    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password
    )
      return "";
    if (tiktokOnly && !/(^|\.)tiktok\.com$/i.test(parsed.hostname)) return "";
    return parsed.href;
  } catch {
    return "";
  }
}

function getEmbed(html) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return webUrl(doc.querySelector("iframe")?.getAttribute("src"), true);
}

export default function TiktokDownloader() {
  const { search } = useLocation();
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState(null);
  const [phase, setPhase] = useState("idle");
  const [progress, setProgress] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const request = useRef(null);
  const stream = useRef(null);
  const input = useRef(null);
  const busy = phase !== "idle";

  const cancel = useCallback(() => {
    request.current?.abort();
    request.current = null;
    stream.current?.close();
    stream.current = null;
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

  const loadPreview = useCallback(
    async (value) => {
      const link = webUrl(value.trim(), true);
      reset(value.trim());
      if (!link) {
        setError("Hãy nhập liên kết video từ tiktok.com.");
        return;
      }
      const controller = new AbortController();
      request.current = controller;
      setPhase("preview");
      try {
        const response = await fetch(base + "/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: link }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Máy chủ chưa lấy được video.");
        if (!controller.signal.aborted) {
          setPreview({
            title: data.title || "Video TikTok",
            embed: getEmbed(data.embedHtml),
            video: webUrl(data.videoUrl),
            image: webUrl(data.thumbnail),
          });
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || "Không lấy được bản xem trước.");
        }
      } finally {
        if (request.current === controller) {
          request.current = null;
          setPhase("idle");
        }
      }
    },
    [reset]
  );

  useEffect(() => {
    const shared = new URLSearchParams(search).get("url");
    if (shared) loadPreview(shared);
    else reset("");
    return cancel;
  }, [search, loadPreview, reset, cancel]);

  function download() {
    const link = webUrl(url.trim(), true);
    if (!link) {
      setError("Hãy nhập liên kết video từ tiktok.com.");
      input.current?.focus();
      return;
    }
    if (stream.current) return;
    setError("");
    setNotice("");
    setResult(null);
    setProgress(null);
    setPhase("download");

    let source;
    function finish() {
      source?.close();
      stream.current = null;
      setPhase("idle");
    }

    try {
      source = new EventSource(
        base + "/download/stream?url=" + encodeURIComponent(link)
      );
      stream.current = source;
      source.onmessage = ({ data }) => {
        if (stream.current !== source) return;
        const [kind, ...parts] = data.split("_");
        const value = parts.join("_");
        if (kind === "PROGRESS") {
          const percent = parseFloat(value);
          if (Number.isFinite(percent)) {
            setProgress(Math.max(0, Math.min(100, percent)));
          }
        } else if (kind === "DONE") {
          finish();
          const href = base + "/download?filename=" + encodeURIComponent(value);
          setResult({ href, file: value });
          const anchor = document.createElement("a");
          anchor.href = href;
          anchor.download = value;
          anchor.target = "_blank";
          anchor.rel = "noopener";
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          setNotice(
            "Video đã sẵn sàng. Nếu trình duyệt chưa tự tải, hãy chọn Lưu tệp về máy."
          );
        } else if (kind === "ERROR") {
          finish();
          setError(value || "Máy chủ chưa xử lý được video.");
        } else if (kind === "FALLBACK") {
          finish();
          setResult({ href: webUrl(value, true) || link });
          setNotice("Máy chủ chưa tải được video. Bạn có thể mở video gốc.");
        }
      };
      source.onerror = () => {
        if (stream.current !== source) return;
        finish();
        setError("Mất kết nối với máy chủ. Bấm Tải video để thử lại.");
      };
    } catch {
      finish();
      setError("Không mở được kết nối tải video.");
    }
  }

  async function paste() {
    try {
      const value = (await navigator.clipboard.readText()).trim();
      if (value) reset(value);
      else setError("Bộ nhớ tạm đang trống.");
    } catch {
      setError("Hãy dán trực tiếp liên kết vào ô nhập.");
    }
    input.current?.focus();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setError("");
      setCopied(true);
      setNotice("Đã sao chép liên kết video.");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice("");
      setError("Trình duyệt chưa cho phép sao chép.");
    }
  }

  return (
    <DownloaderShell
      platformId="tiktok"
      platformName="TikTok"
      icon={FaTiktok}
      title="Tải video TikTok"
      subtitle="Dán liên kết video từ tiktok.com hoặc vm.tiktok.com để xem trước trực tiếp hoặc lưu tệp MP4 về máy."
      placeholder="https://www.tiktok.com/@.../video/..."
      tip="Nhấn nút Chia sẻ → Sao chép liên kết trên ứng dụng TikTok, rồi bấm Dán ở ô trên."
      url={url}
      inputRef={input}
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
        input.current?.focus();
      }}
      onDownload={download}
      onPreview={() => loadPreview(url)}
      onReset={() => {
        reset("");
        input.current?.focus();
      }}
      onCopy={copy}
      onVideoError={() =>
        setError("Không phát được bản xem trước. Bạn vẫn có thể bấm Tải video.")
      }
    />
  );
}
