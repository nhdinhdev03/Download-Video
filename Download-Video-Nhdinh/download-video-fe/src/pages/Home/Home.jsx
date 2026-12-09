import { useRef, useState } from "react";
import {
  FaArrowRight,
  FaBolt,
  FaCheckCircle,
  FaChevronDown,
  FaCut,
  FaDownload,
  FaEye,
  FaLink,
  FaPaste,
  FaShieldAlt,
  FaTimes,
} from "react-icons/fa";
import { Link, useNavigate } from "react-router-dom";
import RecentDownloads from "../../components/RecentDownloads/RecentDownloads";
import SpatialSurface from "../../components/SpatialSurface/SpatialSurface";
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
      {/* Asymmetric 12-Col Hero with 3D Perspective Floor & Spatial Broadcast Deck */}
      <section className="ts-hero" aria-labelledby="ts-hero-title">
        <div className="ts-hero-floor" aria-hidden="true" />
        <div className="ts-wrap ts-hero-grid">
          {/* Left: Flat 2D Precision Command Console */}
          <div className="ts-hero-console ts-fade-up">
            <p className="ts-eyebrow ts-hero-eyebrow">
              <span className="ts-signal-dot" aria-hidden="true" />
              {t("home.heroEyebrow")}
            </p>

            <h1 id="ts-hero-title">
              {t("home.heroTitleLine1")}
              <br />
              {t("home.heroTitleLine2")}
            </h1>

            <p className="ts-hero-sub">{t("home.heroSub")}</p>

            <form
              className="ts-quick-bar"
              onSubmit={handleQuickSubmit}
              noValidate
            >
              <span className="ts-quick-prefix" aria-hidden="true">
                <FaLink size={13} />
              </span>
              <label htmlFor="ts-quick-url" className="ts-sr-only">
                {t("home.quickLabel")}
              </label>
              <input
                ref={quickInputRef}
                id="ts-quick-url"
                type="url"
                inputMode="url"
                enterKeyHint="go"
                autoCapitalize="none"
                autoCorrect="off"
                value={quickUrl}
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
                  }}
                  title={t("home.clearUrl")}
                  aria-label={t("home.clearUrl")}
                >
                  <FaTimes size={12} />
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
                <FaArrowRight size={11} aria-hidden="true" />
              </button>
            </form>

            {detectedPlatform && !quickHint && (
              <p className="ts-quick-detected" role="status" aria-live="polite">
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
              <p className="ts-quick-hint" role="alert">
                {quickHint}
              </p>
            )}

            <div className="ts-hero-foot">
              <Link to="/guide" className="ts-btn ts-btn-light">
                <span>{t("home.viewGuide")}</span>
                <FaArrowRight size={12} aria-hidden="true" />
              </Link>
              <div className="ts-hero-facts">
                {facts.map((item) => (
                  <span key={item} className="ts-chip">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right: 3D 4-Channel Broadcast Monitor Deck */}
          <div className="ts-hero-deck-col ts-fade-up">
            <div className="ts-deck-tabs-wrap">
              <div
                className="ts-tabs ts-deck-tabs"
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
                    aria-controls={`panel-${tab.id}`}
                    tabIndex={activeTab === tab.id ? 0 : -1}
                    className="ts-tab"
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  >
                    {tab.name}
                  </button>
                ))}
              </div>
            </div>

            <SpatialSurface
              maxTilt={5}
              glare
              className="ts-surface ts-deck-card"
            >
              <div
                key={currentTab.id}
                id={`panel-${currentTab.id}`}
                role="tabpanel"
                aria-labelledby={`tab-${currentTab.id}`}
                className="ts-deck-panel"
                data-tab={currentTab.id}
              >
                <div className="ts-deck-top ts-z-1">
                  <div className="ts-deck-id">
                    <span
                      className={`ts-dl-badge ts-dl-badge-${currentTab.id}`}
                    >
                      <ActiveIcon aria-hidden="true" />
                    </span>
                    <div>
                      <span className="ts-deck-code">{currentTab.name}</span>
                      <strong className="ts-deck-spec">
                        {currentTab.specTag}
                      </strong>
                    </div>
                  </div>
                  <span className="ts-chip ts-chip-success">
                    {currentTab.badge}
                  </span>
                </div>

                {/* Adaptive Recessed Viewport with Lifted Z-2 Optical Pill */}
                <div className="ts-deck-screen" aria-hidden="true">
                  <span className="ts-vf-corner tl" />
                  <span className="ts-vf-corner tr" />
                  <span className="ts-vf-corner bl" />
                  <span className="ts-vf-corner br" />
                  <div className="ts-deck-screen-badge ts-z-2">
                    <span className="ts-deck-play">
                      <FaDownload size={13} />
                    </span>
                    <div className="ts-deck-caption">
                      <strong>{currentTab.showcase.previewTitle}</strong>
                      <span>{currentTab.showcase.previewMeta}</span>
                    </div>
                  </div>
                </div>

                <div className="ts-deck-body">
                  <h2>{currentTab.showcase.title}</h2>
                  <p>{currentTab.showcase.desc}</p>

                  <div className="ts-deck-sample">
                    <code>{currentTab.showcase.sample}</code>
                  </div>

                  <div className="ts-deck-tags">
                    {currentTab.showcase.highlights.map((item) => (
                      <span key={item} className="ts-chip">
                        <FaCheckCircle size={10} aria-hidden="true" />
                        {item}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="ts-deck-meter ts-z-1" aria-hidden="true">
                  <div className="ts-deck-meter-head">
                    <span>{t("home.streamStatus")}</span>
                    <strong>{currentTab.showcase.previewProgress}%</strong>
                  </div>
                  <div className="ts-deck-bar">
                    <span
                      style={{
                        width: `${currentTab.showcase.previewProgress}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="ts-deck-footer">
                  <Link
                    to={currentTab.route}
                    className="ts-btn ts-btn-dark ts-deck-cta"
                  >
                    <span>{currentTab.showcase.cta}</span>
                    <FaArrowRight size={12} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </SpatialSurface>
          </div>
        </div>
      </section>

      {/* Recent Downloads on This Device */}
      <div className="ts-home-recent-section">
        <div className="ts-wrap">
          <RecentDownloads />
        </div>
      </div>

      {/* Section 1: 2x2 Spatial Dispatch Tray */}
      <section
        className="ts-section"
        id="vd-tools"
        aria-labelledby="ts-platforms-title"
      >
        <div className="ts-wrap">
          <div className="ts-section-head">
            <p className="ts-eyebrow">{t("home.platformsEyebrow")}</p>
            <h2 id="ts-platforms-title" className="ts-h2">
              {t("home.platformsTitle")}
            </h2>
            <p className="ts-lede">{t("home.platformsLede")}</p>
          </div>

          <div className="ts-dispatch-tray">
            {localizedPlatforms.map(
              ({
                id,
                name,
                route,
                Icon,
                shortDesc,
                badge,
                channelCode,
                rule,
              }) => (
                <SpatialSurface
                  key={id}
                  as={Link}
                  to={route}
                  maxTilt={4.5}
                  glare
                  className={`ts-surface ts-dispatch-card ts-dispatch-${id}`}
                >
                  <div className="ts-dispatch-top">
                    <span className={`ts-dl-badge ts-dl-badge-${id} ts-z-2`}>
                      <Icon aria-hidden="true" />
                    </span>
                    <div className="ts-dispatch-meta">
                      <span className="ts-chip ts-chip-success">{badge}</span>
                    </div>
                  </div>
                  <h3 className="ts-z-1">{name}</h3>
                  <p>{shortDesc}</p>
                  <code className="ts-dispatch-rule">{rule}</code>
                  <span className="ts-dispatch-more">
                    {t("home.openTool")}{" "}
                    <FaArrowRight size={11} aria-hidden="true" />
                  </span>
                </SpatialSurface>
              )
            )}
          </div>
        </div>
      </section>

      {/* Section 2: 7:5 Asymmetric Studio Architecture Bento */}
      <section className="ts-section" aria-labelledby="ts-features-title">
        <div className="ts-wrap">
          <div className="ts-section-head">
            <p className="ts-eyebrow">{t("home.archEyebrow")}</p>
            <h2 id="ts-features-title" className="ts-h2">
              {t("home.archTitle")}
            </h2>
            <p className="ts-lede">{t("home.archLede")}</p>
          </div>

          <div className="ts-bento-grid">
            {/* Left 7-col: 3-Stage Signal Pipeline */}
            <SpatialSurface
              maxTilt={3}
              glare
              className="ts-surface ts-bento-pipeline"
            >
              <div className="ts-bento-head">
                <span className="ts-eyebrow">{t("home.pipelineEyebrow")}</span>
                <h3>{t("home.pipelineTitle")}</h3>
              </div>

              <ol className="ts-pipeline-list">
                {pipelineStages.map(
                  ({ eyebrow, title, desc, chip }, idx) => {
                    const StageIcon = PIPELINE_ICONS[idx] || FaBolt;
                    const step = `0${idx + 1}`;
                    return (
                      <li key={step} className="ts-pipeline-item">
                        <div className="ts-pipeline-rail" aria-hidden="true">
                          <span className="ts-pipeline-num ts-z-1">
                            <StageIcon size={13} />
                          </span>
                        </div>
                        <div className="ts-pipeline-content">
                          <div className="ts-pipeline-meta">
                            <span className="ts-pipeline-step">
                              {step} · {eyebrow}
                            </span>
                            <span className="ts-chip">{chip}</span>
                          </div>
                          <h4>{title}</h4>
                          <p>{desc}</p>
                        </div>
                      </li>
                    );
                  }
                )}
              </ol>
            </SpatialSurface>

            {/* Right 5-col: CapCut 2.5D Before/After Delogo Frame Stack */}
            <SpatialSurface
              maxTilt={4.5}
              glare
              className="ts-surface ts-bento-delogo"
            >
              <div className="ts-bento-head">
                <span className="ts-eyebrow">
                  <FaCut size={11} aria-hidden="true" />
                  {t("home.delogoEyebrow")}
                </span>
                <h3>{t("home.delogoTitle")}</h3>
              </div>

              <div className="ts-delogo-stage" aria-hidden="true">
                <div className="ts-delogo-frame is-before">
                  <div className="ts-delogo-bar">
                    <span>{t("home.delogoBefore")}</span>
                    <span className="ts-delogo-wm">CapCut · @ID</span>
                  </div>
                  <div className="ts-delogo-lines">
                    <i />
                    <i />
                  </div>
                </div>

                <div className="ts-delogo-frame is-after ts-z-2">
                  <div className="ts-delogo-bar">
                    <span>{t("home.delogoAfter")}</span>
                    <span className="ts-chip ts-chip-success">
                      {t("home.delogoBadge")}
                    </span>
                  </div>
                  <div className="ts-delogo-preview">
                    <span className="ts-delogo-reticle" />
                    <div className="ts-delogo-spec">
                      <strong>1080p · 60fps · MP4</strong>
                      <span>{t("home.delogoSpecMeta")}</span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="ts-delogo-desc">
                {t("home.delogoDescPrefix")} <code>/tv2/</code>{" "}
                {t("home.delogoDescMid")} <code>/template-detail/</code>
                {t("home.delogoDescSuffix")}
              </p>

              <Link
                to="/download/capcut"
                className="ts-btn ts-btn-accent ts-delogo-cta"
              >
                <span>{t("home.delogoCta")}</span>
                <FaArrowRight size={12} aria-hidden="true" />
              </Link>
            </SpatialSurface>
          </div>
        </div>
      </section>

      {/* Section 3: Interactive Accordion FAQ */}
      <section className="ts-section" aria-labelledby="ts-faq-title">
        <div className="ts-wrap">
          <div className="ts-section-head">
            <p className="ts-eyebrow">{t("home.faqEyebrow")}</p>
            <h2 id="ts-faq-title" className="ts-h2">
              {t("home.faqTitle")}
            </h2>
          </div>

          <div className="ts-faq-list">
            {faqs.map(({ q, a }, idx) => {
              const isOpen = openFaq === idx;
              const panelId = `ts-faq-panel-${idx}`;
              return (
                <article
                  key={q}
                  className={
                    "ts-surface ts-faq-item" + (isOpen ? " is-open" : "")
                  }
                >
                  <h3>
                    <button
                      type="button"
                      className="ts-faq-trigger"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    >
                      <span>{q}</span>
                      <span className="ts-faq-icon" aria-hidden="true">
                        <FaChevronDown size={12} />
                      </span>
                    </button>
                  </h3>
                  {isOpen && (
                    <div id={panelId} className="ts-faq-panel">
                      <p>{a}</p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
