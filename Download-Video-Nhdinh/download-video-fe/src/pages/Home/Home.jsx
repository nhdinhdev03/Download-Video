import { useEffect, useRef, useState } from "react";
import {
  FaArrowRight,
  FaBolt,
  FaCheckCircle,
  FaChevronDown,
  FaEye,
  FaLink,
  FaPaste,
  FaShieldAlt,
  FaTimes,
} from "react-icons/fa";
import { Link, useNavigate } from "react-router-dom";
import RecentDownloads from "../../components/RecentDownloads/RecentDownloads";
import { PLATFORMS_LIST } from "../../config/platforms";
import { useI18n } from "../../i18n/I18nContext";
import { getNextTabIndex } from "../../utils/keyboard";
import {
  detectPlatform,
  extractUrl,
  PLATFORM_LABELS,
} from "../../utils/validateUrl";
import "./Home.scss";

const PIPELINE_ICONS = [FaBolt, FaEye, FaShieldAlt];

function detectPlatformRoute(raw) {
  const href = extractUrl(raw);
  if (!href) return null;
  const platform = detectPlatform(href);
  if (!platform) return null;
  return `/download/${platform}?url=${encodeURIComponent(href)}`;
}

export default function Home() {
  const navigate = useNavigate();
  const { dict, t } = useI18n();
  const [activeTab, setActiveTab] = useState("tiktok");
  const [quickUrl, setQuickUrl] = useState("");
  const [quickHintKey, setQuickHintKey] = useState("");
  const [openFaq, setOpenFaq] = useState(0);
  const tabRefs = useRef([]);
  const quickInputRef = useRef(null);

  const localizedPlatforms = PLATFORMS_LIST.map((base) => {
    const loc = dict.platforms?.[base.id];
    return loc
      ? {
          ...base,
          badge: loc.badge || base.badge,
          shortDesc: loc.shortDesc || base.shortDesc,
          showcase: {
            ...base.showcase,
            ...(loc.showcase || {}),
          },
        }
      : base;
  });

  const currentTab =
    localizedPlatforms.find((item) => item.id === activeTab) ||
    localizedPlatforms[0];
  const ActiveIcon = currentTab.Icon;
  const detectedPlatform = detectPlatform(quickUrl);
  const detectedMeta = detectedPlatform
    ? localizedPlatforms.find((item) => item.id === detectedPlatform) || null
    : null;
  const DetectedIcon = detectedMeta?.Icon || null;

  useEffect(() => {
    if (detectedPlatform) {
      setActiveTab(detectedPlatform);
    }
  }, [detectedPlatform]);

  const pipelineStages = dict.home?.pipelineStages || [];
  const faqs = dict.home?.faqs || [];
  const facts = dict.home?.facts || [];
  const quickHint = quickHintKey ? t(quickHintKey) : "";

  function handleQuickSubmit(e) {
    e.preventDefault();
    const trimmed = quickUrl.trim();
    if (!trimmed) {
      setQuickHintKey("home.hintEmpty");
      return;
    }
    const target = detectPlatformRoute(trimmed);
    if (!target) {
      setQuickHintKey("home.hintUnsupported");
      return;
    }
    setQuickHintKey("");
    navigate(target);
  }

  async function handleQuickPaste() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setQuickHintKey("home.hintClipboardEmpty");
        return;
      }
      setQuickUrl(text);
      const target = detectPlatformRoute(text);
      if (target) {
        setQuickHintKey("");
        navigate(target);
      } else {
        setQuickHintKey("home.hintPasteCheck");
      }
    } catch {
      setQuickHintKey("home.hintPasteManual");
      quickInputRef.current?.focus();
    }
  }

  function handleTabKeyDown(e, index) {
    const nextIndex = getNextTabIndex(e.key, index, localizedPlatforms.length);
    if (nextIndex >= 0) {
      e.preventDefault();
      setActiveTab(localizedPlatforms[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  return (
    <div className="ts-home">
      <div className="ts-wrap es-hub-grid">
        {/* Left Rail — Platform Timeline (modeled on LoL Esports League Sidebar) */}
        <aside
          className="es-rail-left"
          data-xray="platform-showcase"
          aria-labelledby="catalog-title"
        >
          <div className="es-rail-sticky">
            <div className="es-rail-head">
              <span className="es-rail-brand">{t("home.heroEyebrow")}</span>
              <h2 id="catalog-title" className="es-rail-title">
                {t("guide.toc.platforms")}
              </h2>
            </div>

            <div
              className="es-platform-timeline"
              role="tablist"
              aria-label={t("home.deckTablistAria")}
            >
              {localizedPlatforms.map((tab, idx) => (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={activeTab === tab.id}
                  aria-controls="ts-platform-panel"
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  className="es-timeline-item"
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  <span
                    className={`es-timeline-emblem ts-dl-badge-${tab.id}`}
                    aria-hidden="true"
                  >
                    <tab.Icon size={15} />
                  </span>
                  <span className="es-timeline-copy">
                    <strong>{tab.name}</strong>
                    <small>{tab.specTag}</small>
                  </span>
                  {detectedPlatform === tab.id && (
                    <span className="es-live-dot" aria-hidden="true" />
                  )}
                </button>
              ))}
            </div>

            <Link to="/guide" className="es-rail-footer-link">
              <span>{t("home.viewGuide")}</span>
              <FaArrowRight size={11} aria-hidden="true" />
            </Link>
          </div>
        </aside>

        {/* Center Feed — Command Header + Match-Style Platform Card + Recent Schedule */}
        <div className="es-center-feed">
          {/* Sticky-Feel Broadcast Command Bar */}
          <section className="es-command-panel" aria-labelledby="ts-hero-title">
            <div className="es-command-head">
              <div>
                <h1 id="ts-hero-title" className="es-command-title">
                  <span>{t("home.heroTitleLine1")}</span>{" "}
                  <span className="es-command-accent">
                    {t("home.heroTitleLine2")}
                  </span>
                </h1>
                <p className="es-command-sub">{t("home.heroSub")}</p>
              </div>
              <div className="es-platform-dots" aria-hidden="true">
                {localizedPlatforms.map((item) => (
                  <span
                    key={item.id}
                    className={
                      `es-dot-chip ts-dl-badge-${item.id}` +
                      (detectedPlatform === item.id ? " is-active" : "")
                    }
                    title={item.name}
                  >
                    <item.Icon size={11} />
                  </span>
                ))}
              </div>
            </div>

            <div className="es-command-body">
              <label htmlFor="ts-quick-url" className="es-quick-label">
                {t("home.quickLabel")}
              </label>

              <form
                className={
                  "ts-quick-bar" +
                  (detectedPlatform && !quickHint ? " is-detected" : "") +
                  (quickHint ? " is-invalid" : "")
                }
                data-xray="quick-url-bar"
                onSubmit={handleQuickSubmit}
                noValidate
              >
                <span
                  className={
                    "ts-quick-prefix" +
                    (DetectedIcon
                      ? ` is-platform ts-dl-badge-${detectedPlatform}`
                      : "")
                  }
                  aria-hidden="true"
                >
                  {DetectedIcon ? (
                    <DetectedIcon size={14} />
                  ) : (
                    <FaLink size={14} />
                  )}
                </span>
                <input
                  ref={quickInputRef}
                  id="ts-quick-url"
                  type="url"
                  inputMode="url"
                  enterKeyHint="go"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={quickUrl}
                  aria-invalid={Boolean(quickHint) || undefined}
                  aria-describedby={
                    quickHint
                      ? "ts-quick-hint"
                      : detectedPlatform
                      ? "ts-quick-detected"
                      : undefined
                  }
                  onChange={(e) => {
                    setQuickUrl(e.target.value);
                    if (quickHintKey) setQuickHintKey("");
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData?.getData("text")?.trim();
                    if (!text) return;
                    const target = detectPlatformRoute(text);
                    if (target) {
                      e.preventDefault();
                      setQuickHintKey("");
                      navigate(target);
                    }
                  }}
                  placeholder={t("home.quickPlaceholder")}
                  autoComplete="off"
                  spellCheck={false}
                />
                {quickUrl && (
                  <button
                    type="button"
                    className="ts-field-clear"
                    onClick={() => {
                      setQuickUrl("");
                      setQuickHintKey("");
                      quickInputRef.current?.focus();
                    }}
                    title={t("home.clearUrl")}
                    aria-label={t("home.clearUrl")}
                  >
                    <FaTimes size={13} />
                  </button>
                )}
                <button
                  type="button"
                  className="ts-field-btn ts-quick-paste"
                  onClick={handleQuickPaste}
                  title={t("home.pasteTitle")}
                  aria-label={t("home.pasteAria")}
                >
                  <FaPaste size={13} aria-hidden="true" />
                  <span>{t("home.paste")}</span>
                </button>
                <button type="submit" className="ts-btn ts-btn-accent ts-quick-go">
                  <span>{t("home.go")}</span>
                  <FaArrowRight size={12} aria-hidden="true" />
                </button>
              </form>

              {detectedPlatform && !quickHint && (
                <p
                  id="ts-quick-detected"
                  className="ts-quick-detected"
                  role="status"
                  aria-live="polite"
                >
                  <FaCheckCircle size={13} aria-hidden="true" />
                  <span>
                    {t("home.detectedPrefix")}{" "}
                    <strong>
                      {PLATFORM_LABELS[detectedPlatform]}
                      {detectedPlatform === "capcut"
                        ? t("home.capcutNoLogoSuffix")
                        : ""}
                    </strong>{" "}
                    {t("home.detectedAction", { btn: t("home.go") })}
                  </span>
                </p>
              )}

              {quickHint && (
                <p id="ts-quick-hint" className="ts-quick-hint" role="alert">
                  {quickHint}
                </p>
              )}

              <ul className="es-facts">
                {facts.map((item) => (
                  <li key={item}>
                    <FaCheckCircle size={11} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Match-Style Active Platform Spotlight Card */}
          <div
            key={currentTab.id}
            id="ts-platform-panel"
            role="tabpanel"
            aria-labelledby={`tab-${currentTab.id}`}
            tabIndex={0}
            className="es-spotlight-group"
          >
            <div className="es-spotlight-card">
              <div className="es-spotlight-main">
                <span
                  className={`ts-dl-badge es-spotlight-badge ts-dl-badge-${currentTab.id}`}
                  aria-hidden="true"
                >
                  <ActiveIcon />
                </span>
                <div className="es-spotlight-copy">
                  <h3>{currentTab.showcase.title}</h3>
                  <p>{currentTab.showcase.desc}</p>
                </div>
                <Link
                  to={currentTab.route}
                  className="ts-btn ts-btn-accent es-spotlight-cta"
                >
                  <span>{currentTab.showcase.cta}</span>
                  <FaArrowRight size={12} aria-hidden="true" />
                </Link>
              </div>
              <div className="es-spotlight-strip">
                <span className="es-strip-left">
                  <ActiveIcon size={12} aria-hidden="true" />
                  <span>{currentTab.name}</span>
                </span>
                <span className="es-strip-mid">{currentTab.specTag}</span>
                <span className="es-strip-right">
                  {currentTab.badge || "HD"}
                </span>
              </div>
            </div>
          </div>

          {/* Recent Downloads — styled directly like LoL Esports Schedule Date Groups */}
          <div
            id="recent-downloads"
            className="ts-home-recent-section"
            data-xray="recent-downloads"
          >
            <RecentDownloads />
          </div>
        </div>

        {/* Right Rail — Pipeline (Power Rankings widget) + FAQ (News widget) */}
        <aside className="es-rail-right">
          <div className="es-rail-sticky">
            <section
              className="es-widget"
              aria-labelledby="ts-features-title"
            >
              <div className="es-widget-head">
                <h2 id="ts-features-title" className="es-widget-title">
                  {t("home.pipelineTitle")}
                </h2>
              </div>
              <ol className="es-pipeline-list">
                {pipelineStages.map(({ title, desc }, idx) => {
                  const StageIcon = PIPELINE_ICONS[idx] || FaBolt;
                  return (
                    <li key={title} className="es-pipeline-row">
                      <span className="es-pipeline-rank" aria-hidden="true">
                        0{idx + 1}
                      </span>
                      <span className="es-pipeline-icon" aria-hidden="true">
                        <StageIcon size={13} />
                      </span>
                      <div className="es-pipeline-copy">
                        <h3>{title}</h3>
                        <p>{desc}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section
              id="faq"
              className="es-widget"
              aria-labelledby="ts-faq-title"
            >
              <div className="es-widget-head">
                <h2 id="ts-faq-title" className="es-widget-title">
                  {t("home.faqTitle")}
                </h2>
              </div>
              <div className="es-faq-list">
                {faqs.map(({ q, a }, idx) => {
                  const isOpen = openFaq === idx;
                  const panelId = `ts-faq-panel-${idx}`;
                  return (
                    <article
                      key={q}
                      className={"es-faq-item" + (isOpen ? " is-open" : "")}
                    >
                      <h3>
                        <button
                          type="button"
                          className="es-faq-trigger"
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                        >
                          <span>{q}</span>
                          <FaChevronDown
                            size={11}
                            className="es-faq-caret"
                            aria-hidden="true"
                          />
                        </button>
                      </h3>
                      <div
                        id={panelId}
                        className="es-faq-collapse"
                        aria-hidden={!isOpen}
                      >
                        <div className="es-faq-panel">
                          <p>{a}</p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>
        </aside>
      </div>
    </div>
  );
}
