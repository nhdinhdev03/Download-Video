import { useEffect, useRef, useState } from "react";
import {
  FaArrowRight,
  FaCheck,
  FaExclamationTriangle,
  FaRegCopy,
  FaRobot,
} from "react-icons/fa";
import { Link } from "react-router-dom";
import { useAiAssistant } from "../../components/AiAssistant/AiAssistantContext";
import SpatialSurface from "../../components/SpatialSurface/SpatialSurface";
import { PLATFORMS_LIST } from "../../config/platforms";
import { useClipboardCopy } from "../../hooks/useClipboardCopy";
import { useI18n } from "../../i18n/I18nContext";
import { getNextTabIndex } from "../../utils/keyboard";
import "./Guide.scss";

const TOC_KEYS = [
  { id: "buoc-1", key: "guide.toc.step1" },
  { id: "buoc-2", key: "guide.toc.step2" },
  { id: "buoc-3", key: "guide.toc.step3" },
  { id: "nen-tang", key: "guide.toc.platforms" },
  { id: "luu-y", key: "guide.toc.notes" },
];

export default function Guide() {
  const { dict, t } = useI18n();
  const { openAssistant } = useAiAssistant();
  const [samplePlatform, setSamplePlatform] = useState("tiktok");
  const [selectedQuality, setSelectedQuality] = useState("best");
  const [activeSection, setActiveSection] = useState(TOC_KEYS[0].id);
  const { copiedKey, errorKey, copy, resetCopy } = useClipboardCopy();
  const sampleTabRefs = useRef([]);
  const qualityTabRefs = useRef([]);

  const copied = copiedKey === "sample";
  const copyError = errorKey === "sample";

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const sections = TOC_KEYS.map((item) => document.getElementById(item.id))
      .filter(Boolean);
    if (!sections.length) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: "-96px 0px -55% 0px", threshold: 0.1 }
    );
    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const currentSample =
    PLATFORMS_LIST.find((p) => p.id === samplePlatform) || PLATFORMS_LIST[0];

  const qualities = dict.guide?.qualities || [];
  const activeQuality =
    qualities.find((q) => q.id === selectedQuality) || qualities[0] || {};
  const notesList = dict.guide?.notesList || [];

  function handleSampleTabKeyDown(e, idx) {
    const nextIdx = getNextTabIndex(e.key, idx, PLATFORMS_LIST.length);
    if (nextIdx >= 0) {
      e.preventDefault();
      setSamplePlatform(PLATFORMS_LIST[nextIdx].id);
      resetCopy();
      sampleTabRefs.current[nextIdx]?.focus();
    }
  }

  function handleQualityTabKeyDown(e, idx) {
    const nextIdx = getNextTabIndex(e.key, idx, qualities.length);
    if (nextIdx >= 0) {
      e.preventDefault();
      setSelectedQuality(qualities[nextIdx].id);
      qualityTabRefs.current[nextIdx]?.focus();
    }
  }

  return (
    <div className="ts-wrap ts-guide-page ts-fade-up">
      <header className="ts-guide-head">
        <p className="ts-eyebrow">{t("guide.eyebrow")}</p>
        <h1>{t("guide.title")}</h1>
        <p className="ts-lede">{t("guide.lede")}</p>
        <div className="ts-guide-ai-bar">
          <p className="ts-guide-ai-hint">{t("guide.askAiHint")}</p>
          <button
            type="button"
            className="ts-btn ts-btn-accent ts-guide-ai-btn"
            onClick={(e) =>
              openAssistant({ mode: "help" }, e.currentTarget)
            }
          >
            <FaRobot size={14} aria-hidden="true" />
            <span>{t("guide.askAiBtn")}</span>
          </button>
        </div>
      </header>

      <div className="ts-guide-layout">
        {/* Sticky Left Table of Contents Rail */}
        <aside className="ts-guide-toc" aria-label={t("guide.tocAria")}>
          <div className="ts-surface ts-toc-sticky">
            <p className="ts-toc-title">{t("guide.tocTitle")}</p>
            <ul>
              {TOC_KEYS.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className={activeSection === item.id ? "is-active" : ""}
                    aria-current={
                      activeSection === item.id ? "location" : undefined
                    }
                  >
                    {t(item.key)}
                  </a>
                </li>
              ))}
            </ul>
            <div className="ts-toc-cta">
              <button
                type="button"
                className="ts-btn ts-btn-ghost ts-toc-ai-btn"
                onClick={(e) =>
                  openAssistant({ mode: "help" }, e.currentTarget)
                }
              >
                <FaRobot size={13} aria-hidden="true" />
                <span>{t("guide.askAiBtn")}</span>
              </button>
              <Link to="/download/tiktok" className="ts-btn ts-btn-accent">
                <span>{t("guide.openToolCta")}</span>
                <FaArrowRight size={11} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </aside>

        {/* Main Technical Manual Content */}
        <div className="ts-guide-content">
          <section id="buoc-1" className="ts-surface ts-guide-card">
            <div className="ts-step-head">
              <span className="ts-step-num">01</span>
              <h2>{t("guide.step1Title")}</h2>
            </div>
            <p>
              {t("guide.step1BodyBefore")}{" "}
              <strong>{t("guide.step1Share")}</strong>{" "}
              {t("guide.step1BodyMid")} <strong>{t("guide.step1Copy")}</strong>
              {t("guide.step1BodyEnd")} <em>{t("guide.step1Public")}</em>.
            </p>

            <div
              className="ts-tabs ts-sample-tabs"
              role="tablist"
              aria-label={t("guide.sampleTabsAria")}
            >
              {PLATFORMS_LIST.map((p, idx) => (
                <button
                  key={p.id}
                  ref={(el) => {
                    sampleTabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={samplePlatform === p.id}
                  tabIndex={samplePlatform === p.id ? 0 : -1}
                  className="ts-tab"
                  onClick={() => {
                    setSamplePlatform(p.id);
                    resetCopy();
                  }}
                  onKeyDown={(e) => handleSampleTabKeyDown(e, idx)}
                >
                  {p.name}
                </button>
              ))}
            </div>

            <div className="ts-code-copy">
              <code key={currentSample.id}>{currentSample.sampleUrl}</code>
              <button
                type="button"
                className={
                  "ts-field-btn ts-code-copy-btn" +
                  (copied ? " is-copied" : "")
                }
                onClick={() => copy(currentSample.sampleUrl, "sample")}
                aria-label={t("guide.copySampleAria")}
              >
                {copied ? <FaCheck size={12} /> : <FaRegCopy size={12} />}
                <span>
                  {copied ? t("guide.copiedBtn") : t("guide.copyBtn")}
                </span>
              </button>
            </div>
            {copyError && (
              <p className="ts-copy-hint" role="alert">
                {t("guide.copyError")}
              </p>
            )}
          </section>

          <section id="buoc-2" className="ts-surface ts-guide-card">
            <div className="ts-step-head">
              <span className="ts-step-num">02</span>
              <h2>{t("guide.step2Title")}</h2>
            </div>
            <p>
              {t("guide.step2BodyBefore")}{" "}
              <Link to="/">{t("guide.step2HomeLink")}</Link>{" "}
              {t("guide.step2BodyMid")}{" "}
              <strong>{t("guide.step2Paste")}</strong> {t("guide.step2And")}{" "}
              <strong>{t("guide.step2Preview")}</strong>.
            </p>

            <div className="ts-demo-box" aria-hidden="true">
              <div className="ts-demo-input">
                <span>https://www.capcut.com/tv2/ZSsgNg1gc/</span>
                <span className="ts-demo-btn">{t("guide.step2Preview")}</span>
              </div>
            </div>
          </section>

          <section id="buoc-3" className="ts-surface ts-guide-card">
            <div className="ts-step-head">
              <span className="ts-step-num">03</span>
              <h2>{t("guide.step3Title")}</h2>
            </div>
            <p>
              {t("guide.step3BodyBefore")}{" "}
              <strong>{t("guide.step3Download")}</strong>{" "}
              {t("guide.step3BodyMid")} <strong>{t("guide.step3Save")}</strong>.
            </p>

            <div className="ts-quality-demo">
              <div
                className="ts-tabs"
                role="tablist"
                aria-label={t("guide.qualityTabsAria")}
              >
                {qualities.map((q, idx) => (
                  <button
                    key={q.id}
                    ref={(el) => {
                      qualityTabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={selectedQuality === q.id}
                    tabIndex={selectedQuality === q.id ? 0 : -1}
                    className="ts-tab"
                    onClick={() => setSelectedQuality(q.id)}
                    onKeyDown={(e) => handleQualityTabKeyDown(e, idx)}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
              <p key={selectedQuality} className="ts-quality-note">
                {activeQuality.note}
              </p>
            </div>
          </section>

          <section id="nen-tang" className="ts-surface ts-guide-card">
            <div className="ts-step-head">
              <span className="ts-step-num">04</span>
              <h2>{t("guide.step4Title")}</h2>
            </div>
            <p>{t("guide.step4Desc")}</p>

            <div className="ts-guide-platforms">
              {PLATFORMS_LIST.map(
                ({ id, name, route, Icon, rule, shortDesc, channelCode }) => {
                  const locDesc = dict.platforms?.[id]?.shortDesc || shortDesc;
                  return (
                    <SpatialSurface
                      key={id}
                      as={Link}
                      to={route}
                      maxTilt={3.5}
                      glare
                      className="ts-surface ts-guide-plat-item"
                    >
                      <div className="ts-guide-plat-top">
                        <span
                          className={`ts-dl-badge ts-dl-badge-${id} ts-z-2`}
                        >
                          <Icon aria-hidden="true" />
                        </span>
                        <span className="ts-guide-plat-code">
                          {channelCode}
                        </span>
                      </div>
                      <div className="ts-guide-plat-text">
                        <strong>{name}</strong>
                        <code>{rule}</code>
                        <p>{locDesc}</p>
                      </div>
                      <span className="ts-guide-plat-arrow">
                        {t("guide.openTool")}{" "}
                        <FaArrowRight size={11} aria-hidden="true" />
                      </span>
                    </SpatialSurface>
                  );
                }
              )}
            </div>
          </section>

          <section id="luu-y" className="ts-surface ts-guide-card ts-guide-note">
            <div className="ts-step-head">
              <span className="ts-step-num ts-step-warn">
                <FaExclamationTriangle size={14} aria-hidden="true" />
              </span>
              <h2>{t("guide.notesTitle")}</h2>
            </div>
            <ul>
              {notesList.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
