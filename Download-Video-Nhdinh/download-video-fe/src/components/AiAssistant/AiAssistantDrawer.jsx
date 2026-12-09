import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FaBolt,
  FaBookOpen,
  FaCheck,
  FaCompressAlt,
  FaExclamationTriangle,
  FaExpandAlt,
  FaInfoCircle,
  FaPaperPlane,
  FaRegCopy,
  FaRobot,
  FaStopCircle,
  FaSyncAlt,
  FaTimes,
  FaTrash,
} from "react-icons/fa";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  executeValidatedAiAction,
  sanitizeProposedActions,
} from "../../features/ai-assistant/actionRegistry";
import { usePlatformSettings } from "../../features/performance/PlatformSettingsContext";
import { useClipboardCopy } from "../../hooks/useClipboardCopy";
import { useI18n } from "../../i18n/I18nContext";
import { API_BASE } from "../../utils/api";
import { useAiAssistant } from "./AiAssistantContext";
import "./AiAssistantDrawer.scss";

const REQUEST_TIMEOUT_MS = 16000;
const MAX_QUESTION_LEN = 500;
const MAX_HISTORY_SEND = 6;
const ALLOWED_ACTIONS = new Set(["retry_download", "open_guide", "clear_url"]);

const STAGE_KEYS = {
  validate: "assistant.stages.validate",
  preview: "assistant.stages.preview",
  queued: "assistant.stages.queued",
  fetching: "assistant.stages.fetching",
  downloading: "assistant.stages.downloading",
  cleaning: "assistant.stages.cleaning",
  processing: "assistant.stages.processing",
  transcoding: "assistant.stages.transcoding",
  download: "assistant.stages.download",
};

/** Safe inline text renderer for **bold** and `code` tokens — zero dangerouslySetInnerHTML. */
function SafeFormattedText({ text }) {
  const str = String(text || "");
  const parts = str.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={idx} className="ts-ai-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function defaultSuggestionsFor(ctx, t) {
  if (ctx?.mode === "error" || ctx?.errorCode) {
    return [
      t("assistant.suggestions.whyFailed"),
      t("assistant.suggestions.canRetry"),
      t("assistant.suggestions.missingQuality"),
    ];
  }
  return [
    t("assistant.suggestions.howToMobile"),
    t("assistant.suggestions.howBuilt"),
    t("assistant.suggestions.reduceEffects"),
  ];
}

export default function AiAssistantDrawer() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { lang, setLang, t } = useI18n();
  const {
    themeMode,
    effectivePerf,
    setThemeMode,
    setPerfPreference,
    setFontScale,
  } = usePlatformSettings();
  const {
    open,
    activeContext,
    activeSession,
    closeAssistant,
    updateSession,
    clearSession,
  } = useAiAssistant();
  const { copiedKey, copy } = useClipboardCopy();

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [requestError, setRequestError] = useState(null);
  const [viewMode, setViewMode] = useState("side"); // side | floating | expanded | fullscreen

  const inputRef = useRef(null);
  const bodyRef = useRef(null);
  const messagesEndRef = useRef(null);
  const abortRef = useRef(null);
  const reqSeqRef = useRef(0);
  const sessionKeyRef = useRef(activeContext?.sessionKey || "");
  sessionKeyRef.current = activeContext?.sessionKey || "";

  const messages = activeSession?.messages || [];
  const suggestions = useMemo(() => {
    if (
      Array.isArray(activeSession?.suggestions) &&
      activeSession.suggestions.length > 0
    ) {
      return activeSession.suggestions.slice(0, 3);
    }
    return defaultSuggestionsFor(activeContext, t);
  }, [activeSession?.suggestions, activeContext, t]);

  // Cancel in-flight request if drawer closes or context switches to another task
  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    reqSeqRef.current += 1;
    setBusy(false);
    setStreamingText("");
    setRequestError(null);
  }, [activeContext?.sessionKey, open]);

  useEffect(() => {
    if (!open) return undefined;
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus?.();
    });
    return () => cancelAnimationFrame(id);
  }, [open, activeContext?.sessionKey]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeAssistant({ restoreFocus: true });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, closeAssistant]);

  // Smart auto-scroll: only scroll if near bottom or new message just arrived
  useEffect(() => {
    if (!open) return;
    const el = bodyRef.current;
    if (el) {
      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (distFromBottom < 140 || busy) {
        messagesEndRef.current?.scrollIntoView?.({
          behavior: "auto",
          block: "end",
        });
      }
    }
  }, [open, messages.length, busy, streamingText]);

  const stopGenerating = useCallback(() => {
    const partial = streamingText.trim();
    abortRef.current?.abort();
    abortRef.current = null;
    reqSeqRef.current += 1;
    setBusy(false);
    setStreamingText("");
    if (partial && activeContext) {
      updateSession(activeContext.sessionKey, (cur) => ({
        ...cur,
        messages: [
          ...cur.messages,
          {
            id: `a_stop_${Date.now()}`,
            role: "assistant",
            text: `${partial}…`,
            steps: [],
            source: "ai",
            aiStatus: "stopped",
            statusNotice: t("assistant.stoppedNotice"),
            canRetry: false,
            actions: [],
            proposedActions: [],
          },
        ],
      }));
    }
  }, [streamingText, activeContext, updateSession]);

  const commitFinalResponse = useCallback(
    (targetSessionKey, seq, status, data, originalQuestion) => {
      if (status === 429) {
        const limitMsg = data.error || t("assistant.errors.rateLimited");
        setRequestError({
          kind: "rate_limited",
          message: limitMsg,
          lastQuestion: originalQuestion,
        });
        if (data.reply) {
          const safeActions = Array.isArray(data.actions)
            ? data.actions.filter((a) => ALLOWED_ACTIONS.has(a))
            : [];
          updateSession(targetSessionKey, (cur) => ({
            ...cur,
            suggestions: Array.isArray(data.suggestions)
              ? data.suggestions
              : cur.suggestions,
            messages: [
              ...cur.messages,
              {
                id: `a_${Date.now()}_${seq}`,
                role: "assistant",
                text: String(data.reply),
                steps: Array.isArray(data.steps)
                  ? data.steps.slice(0, 3).map(String)
                  : [],
                source: data.source || "guide",
                aiStatus: "rate_limited",
                statusNotice: limitMsg,
                canRetry: Boolean(data.canRetry),
                actions: safeActions,
                proposedActions: sanitizeProposedActions(data.proposedActions),
              },
            ],
          }));
        }
        return;
      }

      if (status >= 400) {
        setRequestError({
          kind: "unavailable",
          message: data.error || t("assistant.errors.unavailable"),
          lastQuestion: originalQuestion,
        });
        return;
      }

      const safeActions = Array.isArray(data.actions)
        ? data.actions.filter((a) => ALLOWED_ACTIONS.has(a))
        : [];
      const replyText = String(data.reply || "");
      const replySteps = Array.isArray(data.steps)
        ? data.steps.slice(0, 3).map(String)
        : [];

      updateSession(targetSessionKey, (cur) => ({
        ...cur,
        suggestions: Array.isArray(data.suggestions)
          ? data.suggestions
          : cur.suggestions,
        messages: [
          ...cur.messages,
          {
            id: `a_${Date.now()}_${seq}`,
            role: "assistant",
            text: replyText,
            steps: replySteps,
            source: data.source || "guide",
            aiStatus: data.aiStatus || "ok",
            statusNotice: data.statusNotice ? String(data.statusNotice) : "",
            canRetry: Boolean(data.canRetry),
            actions: safeActions,
            proposedActions: sanitizeProposedActions(data.proposedActions),
          },
        ],
      }));
    },
    [t, updateSession]
  );

  const askQuestion = useCallback(
    async (rawText, { skipUserEcho = false } = {}) => {
      const text = (rawText || "").trim();
      if (!text || !activeContext) return;
      if (text.length > MAX_QUESTION_LEN) {
        setRequestError({
          kind: "validation",
          message: t("assistant.errors.tooLong", { max: MAX_QUESTION_LEN }),
          lastQuestion: text,
        });
        return;
      }

      const targetSessionKey = activeContext.sessionKey;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++reqSeqRef.current;

      const recentHistory = messages
        .filter((m) => m && (m.role === "user" || m.role === "assistant") && m.text)
        .slice(-MAX_HISTORY_SEND)
        .map((m) => ({
          role: m.role,
          text: m.text,
        }));

      setRequestError(null);
      setStreamingText("");
      setBusy(true);

      if (!skipUserEcho) {
        updateSession(targetSessionKey, (cur) => ({
          ...cur,
          messages: [
            ...cur.messages,
            { id: `u_${Date.now()}_${seq}`, role: "user", text },
          ],
        }));
      }

      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, REQUEST_TIMEOUT_MS);

      try {
        // Minimal verified context only — NEVER sends full video URL, cookies, or tokens
        const payload = {
          question: text,
          context: {
            page: pathname,
            platform: activeContext.platform || null,
            stage: activeContext.stage || null,
            errorCode: activeContext.errorCode || null,
            quality: activeContext.quality || null,
            lang,
            theme: themeMode,
            perfMode: effectivePerf,
          },
          history: recentHistory,
        };

        // Prefer streaming SSE endpoint when browser supports ReadableStream, fallback cleanly to /ask
        const canStream =
          typeof ReadableStream !== "undefined" &&
          typeof TextDecoder !== "undefined" &&
          activeContext.mode !== "error";

        const endpoint = canStream
          ? `${API_BASE}/assistant/stream`
          : `${API_BASE}/assistant/ask`;

        let res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        // Graceful fallback if /stream is mocked or returns non-SSE in test/older proxy
        const contentType = res.headers?.get?.("content-type") || "";
        if (canStream && (!contentType.includes("text/event-stream") || !res.body?.getReader)) {
          const jsonCheck = await res.json().catch(() => null);
          if (jsonCheck && (jsonCheck.reply || jsonCheck.error)) {
            if (
              reqSeqRef.current !== seq ||
              sessionKeyRef.current !== targetSessionKey
            ) {
              return;
            }
            commitFinalResponse(
              targetSessionKey,
              seq,
              res.status,
              jsonCheck,
              text
            );
            return;
          }
          res = await fetch(`${API_BASE}/assistant/ask`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
        }

        if (contentType.includes("text/event-stream") && res.body?.getReader) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = "";
          let acc = "";
          let receivedDone = false;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (
              reqSeqRef.current !== seq ||
              sessionKeyRef.current !== targetSessionKey
            ) {
              reader.cancel().catch(() => {});
              return;
            }
            buf += decoder.decode(value, { stream: true });
            let idx;
            while ((idx = buf.indexOf("\n\n")) >= 0) {
              const block = buf.slice(0, idx);
              buf = buf.slice(idx + 2);
              for (const line of block.split("\n")) {
                if (!line.startsWith("data:")) continue;
                try {
                  const evt = JSON.parse(line.slice(5).trim());
                  if (evt.type === "delta" && evt.chunk) {
                    acc += evt.chunk;
                    setStreamingText(acc);
                  } else if (evt.type === "done") {
                    receivedDone = true;
                    setStreamingText("");
                    commitFinalResponse(
                      targetSessionKey,
                      seq,
                      evt.httpStatus || 200,
                      evt,
                      text
                    );
                  } else if (evt.type === "error") {
                    receivedDone = true;
                    setStreamingText("");
                    commitFinalResponse(
                      targetSessionKey,
                      seq,
                      evt.status || 400,
                      evt,
                      text
                    );
                  }
                } catch {
                  /* ignore malformed SSE chunk */
                }
              }
            }
          }
          if (!receivedDone && acc) {
            setStreamingText("");
            commitFinalResponse(
              targetSessionKey,
              seq,
              200,
              { reply: acc, steps: [], source: "ai", aiStatus: "ok" },
              text
            );
          }
          return;
        }

        const data = await res.json().catch(() => ({}));
        if (
          reqSeqRef.current !== seq ||
          sessionKeyRef.current !== targetSessionKey
        ) {
          return;
        }
        commitFinalResponse(targetSessionKey, seq, res.status, data, text);
      } catch (err) {
        if (
          reqSeqRef.current !== seq ||
          sessionKeyRef.current !== targetSessionKey
        ) {
          return;
        }
        setStreamingText("");
        if (timedOut) {
          setRequestError({
            kind: "timeout",
            message: t("assistant.errors.timeout"),
            lastQuestion: text,
          });
        } else if (!controller.signal.aborted) {
          setRequestError({
            kind: "unavailable",
            message: t("assistant.errors.network"),
            lastQuestion: text,
          });
        }
      } finally {
        clearTimeout(timer);
        if (reqSeqRef.current === seq) {
          if (abortRef.current === controller) {
            abortRef.current = null;
          }
          setBusy(false);
        }
      }
    },
    [
      activeContext,
      messages,
      pathname,
      lang,
      themeMode,
      effectivePerf,
      t,
      updateSession,
      commitFinalResponse,
    ]
  );

  // Auto-diagnose once on first open from a failed download card
  useEffect(() => {
    if (!open || !activeContext || activeContext.mode !== "error") return;
    if (activeSession?.autoAsked || messages.length > 0) return;

    updateSession(activeContext.sessionKey, (cur) => ({
      ...cur,
      autoAsked: true,
    }));
    askQuestion(t("assistant.suggestions.whyFailed"), { skipUserEcho: false });
  }, [
    open,
    activeContext,
    activeSession?.autoAsked,
    messages.length,
    updateSession,
    askQuestion,
    t,
  ]);

  if (!open || !activeContext) {
    return null;
  }

  const stageLabel = activeContext.stage
    ? t(STAGE_KEYS[activeContext.stage] || "assistant.stages.download")
    : "";

  const handleSubmit = (e) => {
    e.preventDefault();
    if (busy) return;
    const trimmed = input.trim();
    if (!trimmed) return;
    setInput("");
    askQuestion(trimmed);
  };

  const handleRetryAction = () => {
    const fn = activeContext.onRetry;
    if (typeof fn !== "function") return;
    closeAssistant({ restoreFocus: false });
    fn();
  };

  const handleClearUrlAction = () => {
    const fn = activeContext.onClearUrl;
    if (typeof fn !== "function") return;
    closeAssistant({ restoreFocus: false });
    fn();
  };

  const handleProposedAction = (action) => {
    executeValidatedAiAction(action, {
      navigate,
      setThemeMode,
      setLang,
      setPerfPreference,
      setFontScale,
      closeAssistant,
      t,
    });
  };

  const cycleViewMode = () => {
    setViewMode((prev) => {
      if (prev === "side") return "expanded";
      if (prev === "expanded") return "floating";
      return "side";
    });
  };

  return (
    <div
      className={`ts-ai-root is-mode-${viewMode}`}
      role="presentation"
    >
      <div
        className="ts-ai-backdrop"
        onClick={() => closeAssistant({ restoreFocus: true })}
        aria-hidden="true"
      />
      <aside
        className={`ts-ai-drawer is-mode-${viewMode}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ts-ai-title"
      >
        <div className="ts-ai-sheet-handle" aria-hidden="true" />

        <header className="ts-ai-head">
          <div className="ts-ai-head-left">
            <span className="ts-ai-avatar" aria-hidden="true">
              <FaRobot size={15} />
            </span>
            <div>
              <h2 id="ts-ai-title">{t("assistant.title")}</h2>
              <p className="ts-ai-subtitle">{t("assistant.subtitle")}</p>
            </div>
          </div>

          <div className="ts-ai-head-controls">
            {messages.length > 0 && (
              <button
                type="button"
                className="ts-ai-icon-btn"
                onClick={() => clearSession(activeContext.sessionKey)}
                aria-label={t("assistant.clearChat")}
                title={t("assistant.clearChat")}
              >
                <FaTrash size={12} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="ts-ai-icon-btn"
              onClick={cycleViewMode}
              aria-label={t("assistant.resizeFrame")}
              title={t("assistant.resizeFrameTitle")}
            >
              {viewMode === "expanded" || viewMode === "fullscreen" ? (
                <FaCompressAlt size={12} aria-hidden="true" />
              ) : (
                <FaExpandAlt size={12} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="ts-ai-close"
              onClick={() => closeAssistant({ restoreFocus: true })}
              aria-label={t("assistant.closeAria")}
            >
              <FaTimes size={14} aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Verified Error Context Bar */}
        {activeContext.mode === "error" && (
          <div
            className="ts-ai-context-bar"
            aria-label={t("assistant.contextAria")}
          >
            {activeContext.platformName && (
              <span className="ts-ai-ctx-chip">
                {t("assistant.ctxPlatform", {
                  value: activeContext.platformName,
                })}
              </span>
            )}
            {stageLabel && (
              <span className="ts-ai-ctx-chip">
                {t("assistant.ctxStage", { value: stageLabel })}
              </span>
            )}
            {activeContext.errorCode && (
              <span className="ts-ai-ctx-chip is-code">
                {t("assistant.ctxCode", { value: activeContext.errorCode })}
              </span>
            )}
          </div>
        )}

        {/* Messages Thread */}
        <div
          ref={bodyRef}
          className="ts-ai-body"
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {messages.length === 0 && !busy && (
            <div className="ts-ai-welcome">
              <p>{t("assistant.welcomeText")}</p>
              <span className="ts-ai-privacy-note">
                {t("assistant.privacyNote")}
              </span>
            </div>
          )}

          {messages.map((msg) => {
            const showRetryBtn =
              msg.role === "assistant" &&
              msg.canRetry &&
              msg.actions?.includes("retry_download") &&
              typeof activeContext.onRetry === "function";
            const showClearBtn =
              msg.role === "assistant" &&
              msg.actions?.includes("clear_url") &&
              typeof activeContext.onClearUrl === "function";
            const showGuideLink =
              msg.role === "assistant" && msg.actions?.includes("open_guide");
            const proposed = Array.isArray(msg.proposedActions)
              ? msg.proposedActions
              : [];
            const fullCopyText = [
              msg.text,
              ...(msg.steps || []).map((s, i) => `${i + 1}. ${s}`),
            ]
              .filter(Boolean)
              .join("\n");

            return (
              <article key={msg.id} className={`ts-ai-msg is-${msg.role}`}>
                {msg.role === "assistant" && msg.statusNotice && (
                  <p className="ts-ai-status-note">
                    <FaInfoCircle size={12} aria-hidden="true" />
                    <span>{msg.statusNotice}</span>
                  </p>
                )}

                <p className="ts-ai-msg-text">
                  <SafeFormattedText text={msg.text} />
                </p>

                {Array.isArray(msg.steps) && msg.steps.length > 0 && (
                  <ol className="ts-ai-steps">
                    {msg.steps.slice(0, 3).map((step, idx) => (
                      <li key={idx}>
                        <SafeFormattedText text={step} />
                      </li>
                    ))}
                  </ol>
                )}

                {msg.role === "assistant" && (
                  <div className="ts-ai-msg-actions">
                    {showRetryBtn && (
                      <button
                        type="button"
                        className="ts-btn ts-btn-accent ts-ai-action-btn"
                        onClick={handleRetryAction}
                      >
                        <FaSyncAlt size={12} aria-hidden="true" />
                        <span>{t("assistant.retryDownload")}</span>
                      </button>
                    )}

                    {proposed.map((act) => (
                      <button
                        key={`${msg.id}_${act.type}`}
                        type="button"
                        className={`ts-btn ${
                          act.requiresConfirm ? "ts-btn-accent" : "ts-btn-light"
                        } ts-ai-action-btn`}
                        onClick={() => handleProposedAction(act)}
                      >
                        <FaBolt size={11} aria-hidden="true" />
                        <span>
                          {act.requiresConfirm
                            ? t("assistant.confirmPrefix", {
                                label: act.label,
                              })
                            : act.label}
                        </span>
                      </button>
                    ))}

                    {showClearBtn && (
                      <button
                        type="button"
                        className="ts-ai-action-link"
                        onClick={handleClearUrlAction}
                      >
                        {t("downloader.clearUrl")}
                      </button>
                    )}

                    {showGuideLink && (
                      <Link
                        to="/guide"
                        className="ts-ai-action-link"
                        onClick={() => closeAssistant({ restoreFocus: false })}
                      >
                        <FaBookOpen size={12} aria-hidden="true" />
                        <span>{t("assistant.openGuide")}</span>
                      </Link>
                    )}

                    <button
                      type="button"
                      className="ts-ai-copy-btn"
                      onClick={() => copy(fullCopyText, msg.id)}
                      aria-label={t("assistant.copyReply")}
                      title={t("assistant.copyShort")}
                    >
                      {copiedKey === msg.id ? (
                        <FaCheck size={11} aria-hidden="true" />
                      ) : (
                        <FaRegCopy size={11} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                )}
              </article>
            );
          })}

          {busy && (
            <div
              className="ts-ai-msg is-assistant is-typing"
              role="status"
              aria-busy="true"
            >
              {streamingText ? (
                <p className="ts-ai-msg-text">
                  <SafeFormattedText text={streamingText} />
                </p>
              ) : (
                <>
                  <span className="ts-ai-typing-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span>{t("assistant.thinking")}</span>
                </>
              )}
              <button
                type="button"
                className="ts-ai-stop-btn"
                onClick={stopGenerating}
              >
                <FaStopCircle size={12} aria-hidden="true" />
                <span>{t("assistant.stopBtn")}</span>
              </button>
            </div>
          )}

          {requestError && (
            <div className="ts-ai-alert" role="alert">
              <FaExclamationTriangle size={13} aria-hidden="true" />
              <div className="ts-ai-alert-content">
                <p>{requestError.message}</p>
                <div className="ts-ai-alert-btns">
                  {requestError.lastQuestion &&
                    requestError.kind !== "validation" && (
                      <button
                        type="button"
                        className="ts-ai-action-link"
                        onClick={() =>
                          askQuestion(requestError.lastQuestion, {
                            skipUserEcho: true,
                          })
                        }
                      >
                        {t("assistant.retryAsk")}
                      </button>
                    )}
                  {activeContext.canRetry &&
                    typeof activeContext.onRetry === "function" && (
                      <button
                        type="button"
                        className="ts-btn ts-btn-accent ts-ai-action-btn"
                        onClick={handleRetryAction}
                      >
                        <FaSyncAlt size={11} aria-hidden="true" />
                        <span>{t("assistant.retryDownload")}</span>
                      </button>
                    )}
                  <Link
                    to="/guide"
                    className="ts-ai-action-link"
                    onClick={() => closeAssistant({ restoreFocus: false })}
                  >
                    {t("assistant.openGuide")}
                  </Link>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Contextual Suggested Questions + Composer */}
        <div className="ts-ai-foot">
          <div
            className="ts-ai-suggestions"
            aria-label={t("assistant.suggestionsAria")}
          >
            {suggestions.map((q) => (
              <button
                key={q}
                type="button"
                className="ts-ai-chip"
                disabled={busy}
                onClick={() => askQuestion(q)}
              >
                {q}
              </button>
            ))}
          </div>

          <form className="ts-ai-composer" onSubmit={handleSubmit}>
            <label htmlFor="ts-ai-input" className="ts-sr-only">
              {t("assistant.inputLabel")}
            </label>
            <input
              id="ts-ai-input"
              ref={inputRef}
              type="text"
              value={input}
              maxLength={MAX_QUESTION_LEN}
              autoComplete="off"
              placeholder={t("assistant.inputPlaceholder")}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              type="submit"
              className="ts-btn ts-btn-accent ts-ai-send"
              disabled={busy || !input.trim()}
              aria-label={t("assistant.sendAria")}
            >
              <FaPaperPlane size={13} aria-hidden="true" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
