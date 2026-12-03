import { useCallback, useEffect, useRef, useState } from "react";
import { FaDownload, FaPaste, FaRegCopy, FaTiktok } from "react-icons/fa";
import { useLocation } from "react-router-dom";
import "./TiktokDownloader.scss";

const { hostname, protocol } = window.location;
const local =
  /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(
    hostname,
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
      setPhase("idle");
    },
    [cancel],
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
        if (!controller.signal.aborted)
          setPreview({
            title: data.title || "Video TikTok",
            embed: getEmbed(data.embedHtml),
            video: webUrl(data.videoUrl),
            image: webUrl(data.thumbnail),
          });
      } catch (err) {
        if (!controller.signal.aborted)
          setError(err.message || "Không lấy được bản xem trước.");
      } finally {
        if (request.current === controller) {
          request.current = null;
          setPhase("idle");
        }
      }
    },
    [reset],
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
        base + "/download/stream?url=" + encodeURIComponent(link),
      );
      stream.current = source;
      source.onmessage = ({ data }) => {
        if (stream.current !== source) return;
        const [kind, ...parts] = data.split("_");
        const value = parts.join("_");
        if (kind === "PROGRESS") {
          const percent = parseFloat(value);
          if (Number.isFinite(percent))
            setProgress(Math.max(0, Math.min(100, percent)));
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
            "Video đã sẵn sàng. Nếu trình duyệt chưa tải, hãy chọn Lưu tệp.",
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
      setError("Hãy dán trực tiếp vào ô liên kết.");
    }
    input.current?.focus();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setError("");
      setNotice("Đã sao chép liên kết.");
    } catch {
      setNotice("");
      setError("Trình duyệt chưa cho phép sao chép.");
    }
  }

  return (
    <div className="vd-wrap vd-work">
      <header className="vd-work-title">
        <span className="vd-app-icon">
          <FaTiktok />
        </span>
        <h1>Tải video TikTok</h1>
        <p>Dán liên kết để xem trước hoặc tải video trực tiếp về máy.</p>
      </header>
      <section className="vd-panel" aria-label="Tải video TikTok">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) loadPreview(url);
          }}
        >
          <label htmlFor="vd-url">Liên kết video</label>
          <div className="vd-input">
            <input
              id="vd-url"
              ref={input}
              type="url"
              value={url}
              readOnly={phase === "download"}
              onChange={(event) => reset(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder="https://www.tiktok.com/@.../video/..."
            />
            <button type="button" onClick={paste} disabled={busy}>
              <FaPaste /> Dán
            </button>
          </div>
          <div className="vd-work-actions">
            <button
              type="button"
              className="vd-button vd-bright"
              disabled={busy}
              onClick={download}
            >
              <FaDownload />
              {phase === "download" ? "Đang xử lý…" : "Tải video"}
            </button>
            <button className="vd-button" disabled={busy}>
              {phase === "preview" ? "Đang xem trước…" : "Xem trước"}
            </button>
            {(preview || result) && (
              <button
                className="vd-button"
                type="button"
                disabled={busy}
                onClick={() => {
                  reset("");
                  input.current.focus();
                }}
              >
                Video khác
              </button>
            )}
          </div>
        </form>
        {phase === "download" && (
          <div className="vd-progress">
            <label htmlFor="vd-progress">
              Đang chuẩn bị video{" "}
              {progress !== null && Math.round(progress) + "%"}
            </label>
            <progress
              id="vd-progress"
              max="100"
              value={progress ?? undefined}
            />
          </div>
        )}
        {error && (
          <p className="vd-feedback vd-error" role="alert">
            {error}
          </p>
        )}
        <div role="status">
          {notice && <p className="vd-feedback">{notice}</p>}
        </div>
        {result && (
          <a
            className="vd-button"
            href={result.href}
            download={result.file}
            target="_blank"
            rel="noreferrer"
          >
            {result.file ? "Lưu tệp" : "Mở video gốc"} ↗
          </a>
        )}
      </section>
      {preview && (
        <section className="vd-panel vd-preview" aria-label="Bản xem trước">
          <div className="vd-preview-head">
            <h2>{preview.title}</h2>
            <button className="vd-button" onClick={copy}>
              <FaRegCopy /> Sao chép link
            </button>
          </div>
          {preview.embed ? (
            <iframe title="Video TikTok" src={preview.embed} allowFullScreen />
          ) : preview.video ? (
            <video
              src={preview.video}
              controls
              playsInline
              preload="metadata"
              onError={() =>
                setError(
                  "Không phát được bản xem trước. Bạn vẫn có thể thử tải video.",
                )
              }
            />
          ) : preview.image ? (
            <img
              src={preview.image}
              alt="Hình thu nhỏ của video TikTok"
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
            />
          ) : (
            <p>Video này chưa có hình xem trước.</p>
          )}
        </section>
      )}
    </div>
  );
}
