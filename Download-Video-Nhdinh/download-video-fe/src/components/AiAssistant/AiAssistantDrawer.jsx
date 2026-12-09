import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FaBookOpen,
  FaExclamationTriangle,
  FaInfoCircle,
  FaPaperPlane,
  FaRobot,
  FaSyncAlt,
  FaTimes,
} from "react-icons/fa";
import { Link } from "react-router-dom";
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
    t("assistant.suggestions.missingQuality"),
    t("assistant.suggestions.playbackMode"),
  ];
}

export default function AiAssistantDrawer() {
  const { t } = useI18n();
  const { open, activeContext, activeSession, closeAssistant, updateSession } =
    useAiAssistant();

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState(null);

  const inputRef = useRef(null);
  const closeBtnRef = useRef(null);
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
    setRequestError(null);
  }, [activeContext?.sessionKey, open]);

  // Focus input / close button cleanly when drawer opens
  useEffect(() => {
    if (!open) return undefined;
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus?.();
    });
    return () => cancelAnimationFrame(id);
  }, [open, activeContext?.sessionKey]);

  // Escape closes and returns focus to opener button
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

  // Scroll latest reply into view cleanly
  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView?.({
      behavior: "auto",
      block: "end",
    });
  }, [open, messages.length, busy]);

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

      // Build sanitized recent turn history before appending new question
      const recentHistory = messages
        .filter((m) => m && (m.role === "user" || m.role === "assistant") && m.text)
        .slice(-MAX_HISTORY_SEND)
        .map((m) => ({
          role: m.role,
          text: m.text,
        }));

      setRequestError(null);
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
        const payload = {
          question: text,
          context: {
            platform: activeContext.platform || null,
            stage: activeContext.stage || null,
            errorCode: activeContext.errorCode || null,
            quality: activeContext.quality || null,
          },
          history: recentHistory,
        };

        const res = await fetch(`${API_BASE}/assistant/ask`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));

        // Ignore stale response if user switched task or closed drawer
        if (
          reqSeqRef.current !== seq ||
          sessionKeyRef.current !== targetSessionKey
        ) {
          return;
        }

        if (res.status === 429) {
          const limitMsg = data.error || t("assistant.errors.rateLimited");
          setRequestError({
            kind: "rate_limited",
            message: limitMsg,
            lastQuestion: text,
          });
          // If backend returned verified fallback guide alongside 429, still display it!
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
                },
              ],
            }));
          }
          return;
        }

        if (!res.ok) {
          setRequestError({
            kind: "unavailable",
            message: data.error || t("assistant.errors.unavailable"),
            lastQuestion: text,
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
            },
          ],
        }));
      } catch (err) {
        if (
          reqSeqRef.current !== seq ||
          sessionKeyRef.current !== targetSessionKey
        ) {
          return;
        }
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
    [activeContext, messages, t, updateSession]
  );

  // When opened from a failed download card for the first time, automatically diagnose the error once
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

  const handleClearAction = () => {
    const fn = activeContext.onClearUrl;
    if (typeof fn !== "function") return;
    closeAssistant({ restoreFocus: false });
    fn();
  };

  return (
    <div className="ts-ai-root" role="presentation">
      <div
        className="ts-ai-backdrop"
        onClick={() => closeAssistant({ restoreFocus: true })}
        aria-hidden="true"
      />
      <aside
        className="ts-ai-drawer"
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
          <button
            ref={closeBtnRef}
            type="button"
            className="ts-ai-close"
            onClick={() => closeAssistant({ restoreFocus: true })}
            aria-label={t("assistant.closeAria")}
          >
            <FaTimes size={14} aria-hidden="true" />
          </button>
        </header>

        {/* Verified Error Context Bar (never includes full URL, cookie or raw log) */}
        {activeContext.mode === "error" && (
          <div className="ts-ai-context-bar" aria-label={t("assistant.contextAria")}>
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

        {/* Messages Thread (strictly plain React text, zero HTML execution) */}
        <div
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

            return (
              <article
                key={msg.id}
                className={`ts-ai-msg is-${msg.role}`}
              >
                {msg.role === "assistant" && msg.statusNotice && (
                  <p className="ts-ai-status-note">
                    <FaInfoCircle size={12} aria-hidden="true" />
                    <span>{msg.statusNotice}</span>
                  </p>
                )}

                <p className="ts-ai-msg-text">{msg.text}</p>

                {Array.isArray(msg.steps) && msg.steps.length > 0 && (
                  <ol className="ts-ai-steps">
                    {msg.steps.slice(0, 3).map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                )}

                {(showRetryBtn || showClearBtn || showGuideLink) && (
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
                    {showClearBtn && (
                      <button
                        type="button"
                        className="ts-ai-action-link"
                        onClick={handleClearAction}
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
              <span className="ts-ai-typing-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>{t("assistant.thinking")}</span>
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

        {/* Contextual Suggested Questions */}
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
