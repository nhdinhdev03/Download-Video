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
import coverPhoto from "../../assets/ha-giang.webp";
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
      <section className="studio-cover" aria-labelledby="ts-hero-title">
        <img className="studio-cover-image" src={coverPhoto} alt="" fetchpriority="high" width="1536" height="1024" />
        <div className="ts-wrap studio-cover-copy">
          <p className="studio-kicker">{t("home.heroEyebrow")}</p>
          <h1 id="ts-hero-title">{t("home.heroTitleLine1")} <em>{t("home.heroTitleLine2")}</em></h1>
          <p className="studio-intro">{t("home.heroSub")}</p>
        </div>
      </section>

      <div className="ts-wrap studio-workspace">
        <div className="studio-import">
          <label htmlFor="ts-quick-url" className="ts-quick-label">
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
              {DetectedIcon ? <DetectedIcon size={13} /> : <FaLink size={13} />}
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

          <ul className="studio-facts">
            {facts.map(item => <li key={item}><FaCheckCircle aria-hidden="true" />{item}</li>)}
          </ul>
        </div>

        <section className="studio-catalog" data-xray="platform-showcase" aria-labelledby="catalog-title">
          <div className="studio-section-title">
            <h2 id="catalog-title">{t("guide.toc.platforms")}</h2>
            <Link to="/guide">{t("home.viewGuide")} <FaArrowRight aria-hidden="true" /></Link>
          </div>
          <div
            className="studio-platform-tabs"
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
                className="studio-platform-tab"
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
              >
                <tab.Icon aria-hidden="true" />
                <span>{tab.name}</span>
              </button>
            ))}
          </div>

          <div key={currentTab.id} id="ts-platform-panel" role="tabpanel"
            aria-labelledby={`tab-${currentTab.id}`} tabIndex={0} className="studio-platform-detail">
            <span className={`ts-dl-badge ts-dl-badge-${currentTab.id}`}><ActiveIcon aria-hidden="true" /></span>
            <div>
              <h3>{currentTab.showcase.title}</h3>
              <p>{currentTab.showcase.desc}</p>
            </div>
            <Link to={currentTab.route} className="ts-btn ts-btn-dark">{currentTab.showcase.cta} <FaArrowRight aria-hidden="true" /></Link>
          </div>
        </section>
      </div>

      {/* Recent Downloads on This Device */}
      <div
        id="recent-downloads"
        className="ts-home-recent-section"
        data-xray="recent-downloads"
      >
        <div className="ts-wrap">
          <RecentDownloads />
        </div>
      </div>

      <section className="ts-section" aria-labelledby="ts-features-title">
        <div className="ts-wrap">
          <div className="ts-section-head">
            <h2 id="ts-features-title" className="ts-h2">
              {t("home.pipelineTitle")}
            </h2>
          </div>

          <ol className="ts-workflow-strip">
            {pipelineStages.map(({ title, desc }, idx) => {
              const StageIcon = PIPELINE_ICONS[idx] || FaBolt;
              return (
                <li key={title} className="ts-surface ts-workflow-card">
                  <div className="ts-workflow-top">
                    <span className="ts-pipeline-num" aria-hidden="true">
                      <StageIcon size={13} />
                    </span>
                  </div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section id="faq" className="ts-section" aria-labelledby="ts-faq-title">
        <div className="ts-wrap">
          <div className="ts-section-head">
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
                  <div
                    id={panelId}
                    className="ts-faq-collapse"
                    aria-hidden={!isOpen}
                  >
                    <div className="ts-faq-panel">
                      <p>{a}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
