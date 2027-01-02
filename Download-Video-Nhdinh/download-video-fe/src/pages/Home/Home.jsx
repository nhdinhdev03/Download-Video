import { useCallback, useEffect, useRef, useState } from "react";
import {
  LuArrowRight, LuArrowUpRight, LuBookOpen, LuChevronDown, LuCircleCheck,
  LuCircleHelp, LuCirclePlay, LuClipboard, LuDownload, LuLink2, LuLoaderCircle, LuX,
} from "react-icons/lu";
import { Link, useNavigate } from "react-router-dom";
import { UsageNotice } from "../../components/CopyrightNotice/CopyrightNoticeModal";
import Signal from "../../components/Shared/Signal";
import RecentDownloads from "../../components/RecentDownloads/RecentDownloads";
import { PLATFORM_NAV_ITEMS, PLATFORM_NAV_MAP } from "../../config/navigation";
import { useI18n } from "../../i18n/I18nContext";
import { getNextTabIndex } from "../../utils/keyboard";
import { detectPlatform, extractUrl, PLATFORM_LABELS } from "../../utils/validateUrl";
import "./Home.scss";

const STEP_ICONS = [LuLink2, LuCirclePlay, LuDownload];

function preloadDownloader() {
  if (!navigator.connection?.saveData) {
    import("../../components/DownloaderShell/PlatformDownloader").catch(() => {});
  }
}

function QuickDownload({ onDetected }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [{ quickUrl, detectedPlatform }, setInput] = useState({ quickUrl: "", detectedPlatform: null });
  const [quickHintKey, setQuickHintKey] = useState("");
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const pasteVersion = useRef(0);
  const quickInputRef = useRef(null);
  const isApple = /Mac|iPhone|iPad/.test(navigator.platform);
  const DetectedIcon = PLATFORM_NAV_MAP[detectedPlatform]?.Icon;
  const quickHint = quickHintKey ? t(quickHintKey) : "";

  // Invalidate pending clipboard reads on navigation, typing or clear.
  useEffect(() => () => { pasteVersion.current++; }, []);

  function updateUrl(value) {
    pasteVersion.current++;
    setReading(false);
    const platform = detectPlatform(value);
    setInput({ quickUrl: value, detectedPlatform: platform });
    setQuickHintKey("");
    if (platform) onDetected(platform);
  }

  const openLink = useCallback((text) => {
    const platform = detectPlatform(text);
    if (!platform) return false;
    navigate(`/download/${platform}?url=${encodeURIComponent(extractUrl(text))}`);
    return true;
  }, [navigate]);

  useEffect(() => {
    function pasteLink(event) {
      if (event.defaultPrevented || event.target?.isContentEditable ||
          event.target?.closest?.("textarea, input, [role='dialog'], [role='menu']") ||
          document.querySelector('[aria-modal="true"]')) return;
      const text = event.clipboardData?.getData("text");
      if (text && openLink(text)) {
        event.preventDefault();
        pasteVersion.current++;
      }
    }

    document.addEventListener("paste", pasteLink);
    return () => document.removeEventListener("paste", pasteLink);
  }, [openLink]);

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    const data = event.dataTransfer;
    const link = data.getData("text/uri-list").split(/\r?\n/).find((line) => line && !line.startsWith("#"));
    const text = link || data.getData("text/plain");
    if (!text) return;
    updateUrl(text);
    if (!openLink(text)) {
      setQuickHintKey("home.hintUnsupported");
      quickInputRef.current?.focus();
    }
  }

  function handleQuickSubmit(event) {
    event.preventDefault();
    pasteVersion.current++;
    setReading(false);
    if (openLink(quickUrl)) return;
    setQuickHintKey(quickUrl.trim() ? "home.hintUnsupported" : "home.hintEmpty");
    quickInputRef.current?.focus();
  }

  async function handleQuickPaste() {
    const version = ++pasteVersion.current;
    setReading(true);
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (version !== pasteVersion.current) return;
      if (!text) {
        setQuickHintKey("home.hintClipboardEmpty");
      } else if (!openLink(text)) {
        setInput({ quickUrl: text, detectedPlatform: null });
        setQuickHintKey("home.hintPasteCheck");
      }
    } catch {
      if (version !== pasteVersion.current) return;
      setQuickHintKey("home.hintPasteManual");
      quickInputRef.current?.focus();
    } finally {
      if (version === pasteVersion.current) setReading(false);
    }
  }

  return (
    <div
      className={"quick-tool" + (dragging ? " is-dragging" : "")}
      onDragOver={(event) => {
        event.preventDefault();
        if (event.dataTransfer.types.some(type => type === "text/plain" || type === "text/uri-list")) {
          event.dataTransfer.dropEffect = "copy";
          if (!dragging) setDragging(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <label htmlFor="ts-quick-url" className="ts-sr-only">{t("home.quickLabel")}</label>
      <form
        className={"ts-quick-bar" + (quickHint ? " is-invalid" : detectedPlatform ? " is-detected" : "")}
        data-xray="quick-url-bar"
        onSubmit={handleQuickSubmit}
        noValidate
      >
        <span className="ts-quick-prefix" aria-hidden="true">
          {DetectedIcon ? <DetectedIcon size={20} /> : <LuLink2 size={23} />}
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
          aria-describedby={quickHint || detectedPlatform ? "quick-feedback" : undefined}
          onFocus={preloadDownloader}
          onChange={(e) => updateUrl(e.target.value)}
          onPaste={(e) => {
            const text = e.clipboardData?.getData("text")?.trim();
            if (text && openLink(text)) {
              e.preventDefault();
              pasteVersion.current++;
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
              updateUrl("");
              quickInputRef.current?.focus();
            }}
            aria-label={t("home.clearUrl")}
          >
            <LuX size={18} />
          </button>
        )}
        <button
          type="button"
          className="ts-field-btn ts-quick-paste"
          onClick={handleQuickPaste}
          disabled={reading}
          aria-busy={reading}
          title={t("home.pasteTitle")}
          aria-keyshortcuts={isApple ? "Meta+V" : "Control+V"}
          aria-label={t("home.pasteAria")}
        >
          {reading ? <LuLoaderCircle className="ts-spin" size={17} /> : <LuClipboard size={17} />}
          <span>{t("home.paste")}</span>
          <kbd aria-hidden="true" data-keys={isApple ? "⌘ V" : "Ctrl V"} />
        </button>
        <button type="submit" className="ts-btn ts-btn-accent ts-quick-go">
          <LuDownload size={20} aria-hidden="true" />
          {t("home.go")}
        </button>
      </form>
      <div id="quick-feedback">
        {detectedPlatform && !quickHint && (
          <p className="ts-quick-detected" role="status">
            <LuCircleCheck size={16} aria-hidden="true" />
            <span>
              {t("home.detectedPrefix")}{" "}
              <strong>
                {PLATFORM_LABELS[detectedPlatform]}
                {detectedPlatform === "capcut" ? t("home.capcutNoLogoSuffix") : ""}
              </strong>{" "}
              {t("home.detectedAction", { btn: t("home.go") })}
            </span>
          </p>
        )}
        {quickHint && <p className="ts-quick-hint" role="alert">{quickHint}</p>}
      </div>
    </div>
  );
}

function DownloadHero() {
  const { t, dict } = useI18n();
  const [activeTab, setActiveTab] = useState("tiktok");
  const tabRefs = useRef([]);
  const current = PLATFORM_NAV_MAP[activeTab];
  const showcase = dict.platforms[activeTab].showcase;

  function handleTabKeyDown(event, index) {
    const next = getNextTabIndex(event.key, index, PLATFORM_NAV_ITEMS.length);
    if (next < 0) return;
    event.preventDefault();
    setActiveTab(PLATFORM_NAV_ITEMS[next].id);
    tabRefs.current[next]?.focus();
  }

  return (
    <section className="download-hero" aria-labelledby="ts-hero-title">
      <div className="hero-signal" aria-hidden="true">
        <Signal />
        <Signal />
      </div>
      <div className="ts-wrap-narrow">
        <h1 id="ts-hero-title">
          {t("home.heroTitleLine1")} <span>{t("home.heroTitleLine2")}</span>
        </h1>
        <p className="hero-summary">{t("home.heroSub")}</p>
        <QuickDownload onDetected={setActiveTab} />
        <div className="platform-picker" data-xray="platform-showcase">
          <div role="tablist" aria-label={t("home.deckTablistAria")}>
            {PLATFORM_NAV_ITEMS.map(({ id, Icon, name }, index) => (
              <button
                key={id}
                ref={(el) => { tabRefs.current[index] = el; }}
                type="button"
                role="tab"
                id={`tab-${id}`}
                aria-selected={activeTab === id}
                aria-controls="ts-platform-panel"
                tabIndex={activeTab === id ? 0 : -1}
                onClick={() => setActiveTab(id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
              >
                <span className={`platform-logo is-${id}`} aria-hidden="true"><Icon /></span>
                <span>{name}</span>
              </button>
            ))}
          </div>
          <div id="ts-platform-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
            <span>{showcase.highlights[0]}</span>
            <Link to={current.route} onFocus={preloadDownloader} onPointerEnter={preloadDownloader}>
              {showcase.cta} <LuArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const { t, dict } = useI18n();
  return (
    <section className="ts-surface home-steps" aria-labelledby="ts-features-title">
      <div className="home-section-title">
        <LuBookOpen size={22} aria-hidden="true" />
        <h2 id="ts-features-title">{t("home.pipelineTitle")}</h2>
      </div>
      <ol>
        {dict.home.pipelineStages.map(({ title, desc }, index) => {
          const Icon = STEP_ICONS[index];
          return (
            <li key={title}>
              <span className="step-symbol" aria-hidden="true"><Icon size={20} /></span>
              <div><h3>{title}</h3><p>{desc}</p></div>
            </li>
          );
        })}
      </ol>
      <Link to="/guide">
        {t("home.viewGuide")} <LuArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}

function Faq() {
  const { t, dict } = useI18n();
  const [openFaq, setOpenFaq] = useState(-1);
  return (
    <section id="faq" className="ts-surface home-faq" aria-labelledby="ts-faq-title">
      <div className="home-section-title">
        <LuCircleHelp size={22} aria-hidden="true" />
        <h2 id="ts-faq-title">{t("home.faqTitle")}</h2>
      </div>
      {dict.home.faqs.map(({ q, a }, index) => {
        const expanded = openFaq === index;
        const id = `ts-faq-panel-${index}`;
        return (
          <article key={q}>
            <h3>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={id}
                onClick={() => setOpenFaq(expanded ? -1 : index)}
              >
                {q}<LuChevronDown size={18} aria-hidden="true" />
              </button>
            </h3>
            <p id={id} hidden={!expanded}>{a}</p>
          </article>
        );
      })}
    </section>
  );
}

export default function Home() {
  return (
    <div className="ts-home">
      <DownloadHero />
      <div className="ts-wrap home-content">
        <UsageNotice />
        <div id="recent-downloads" data-xray="recent-downloads">
          <RecentDownloads />
        </div>
        <HowItWorks />
        <Faq />
      </div>
    </div>
  );
}
