import { useEffect, useRef, useState } from "react";
import {
  FaBookOpen,
  FaCheck,
  FaCommentDots,
  FaEnvelope,
  FaExternalLinkAlt,
  FaFacebookMessenger,
  FaGithub,
  FaPaperPlane,
  FaRegCopy,
  FaRobot,
  FaTimes,
} from "react-icons/fa";
import { Link, useLocation } from "react-router-dom";
import { CONTACT_CONFIG } from "../../config/contact";
import { PLATFORM_NAV_MAP } from "../../config/navigation";
import { useDeveloperXRay } from "../../features/developer-xray/DeveloperXRayContext";
import { useClipboardCopy } from "../../hooks/useClipboardCopy";
import { useI18n } from "../../i18n/I18nContext";
import { onPlatformEvent } from "../../shared/services/platformBus";
import { useAiAssistant } from "../AiAssistant/AiAssistantContext";
import "./FloatingSupportDock.scss";

function detectRoutePlatform(pathname) {
  const match = /^\/download\/([a-z0-9_-]+)/i.exec(pathname || "");
  if (!match) return null;
  const id = match[1].toLowerCase();
  return PLATFORM_NAV_MAP[id] || null;
}

export default function FloatingSupportDock() {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const { open: aiOpen, openAssistant } = useAiAssistant();
  const { enabled: xrayOpen } = useDeveloperXRay();
  const [contactOpen, setContactOpen] = useState(false);
  const { copiedKey, copy } = useClipboardCopy();
  const dockRef = useRef(null);
  const contactBtnRef = useRef(null);

  const isAdminRoute =
    pathname === "/admin" || pathname.startsWith("/admin/");

  // Close contact popover on route change or when AI drawer opens
  useEffect(() => {
    setContactOpen(false);
  }, [pathname, aiOpen]);

  // Allow AI action OPEN_FEEDBACK to open Contact popover directly
  useEffect(() => {
    return onPlatformEvent("contact:open", () => setContactOpen(true));
  }, []);

  // Escape & outside-click handling while contact popover is open
  useEffect(() => {
    if (!contactOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setContactOpen(false);
        contactBtnRef.current?.focus?.();
      }
    };
    const handlePointerDown = (e) => {
      if (dockRef.current && !dockRef.current.contains(e.target)) {
        setContactOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [contactOpen]);

  if (isAdminRoute || aiOpen || xrayOpen) {
    return null;
  }

  const routePlatform = detectRoutePlatform(pathname);

  const handleOpenAi = (triggerEl) => {
    setContactOpen(false);
    openAssistant(
      {
        mode: "help",
        platform: routePlatform?.id || null,
        platformName: routePlatform?.name || null,
      },
      triggerEl
    );
  };

  return (
    <div
      className="ts-fab-dock"
      ref={dockRef}
      data-xray="floating-dock"
      aria-label={t("floatingSupport.dockAria")}
    >
      {contactOpen && (
        <section
          id="ts-contact-popover"
          className="ts-contact-popover"
          role="dialog"
          aria-label={t("floatingSupport.contactTitle")}
        >
          <header className="ts-contact-head">
            <div>
              <h3>{t("floatingSupport.contactTitle")}</h3>
              <p>{t("floatingSupport.contactSubtitle")}</p>
            </div>
            <button
              type="button"
              className="ts-contact-close"
              onClick={() => {
                setContactOpen(false);
                contactBtnRef.current?.focus?.();
              }}
              aria-label={t("floatingSupport.closeContactAria")}
            >
              <FaTimes size={13} aria-hidden="true" />
            </button>
          </header>

          <div className="ts-contact-list">
            {CONTACT_CONFIG.email && (
              <div className="ts-contact-row">
                <a
                  href={`mailto:${CONTACT_CONFIG.email}?subject=${encodeURIComponent(
                    "Hỗ trợ Nhdinh Downloader"
                  )}`}
                  className="ts-contact-link"
                >
                  <span className="ts-contact-icon is-mail" aria-hidden="true">
                    <FaEnvelope size={14} />
                  </span>
                  <span className="ts-contact-text">
                    <strong>{t("floatingSupport.emailLabel")}</strong>
                    <span>{CONTACT_CONFIG.email}</span>
                  </span>
                </a>
                <button
                  type="button"
                  className={
                    "ts-contact-copy" +
                    (copiedKey === "contact-email" ? " is-copied" : "")
                  }
                  onClick={() => copy(CONTACT_CONFIG.email, "contact-email")}
                  aria-label={t("floatingSupport.copyEmailAria")}
                  title={t("floatingSupport.copyEmailAria")}
                >
                  {copiedKey === "contact-email" ? (
                    <FaCheck size={12} aria-hidden="true" />
                  ) : (
                    <FaRegCopy size={12} aria-hidden="true" />
                  )}
                </button>
              </div>
            )}

            {CONTACT_CONFIG.githubIssues && (
              <a
                href={CONTACT_CONFIG.githubIssues}
                target="_blank"
                rel="noopener noreferrer"
                className="ts-contact-link ts-contact-item"
              >
                <span className="ts-contact-icon is-gh" aria-hidden="true">
                  <FaGithub size={15} />
                </span>
                <span className="ts-contact-text">
                  <strong>{t("floatingSupport.githubLabel")}</strong>
                  <span>{t("floatingSupport.githubDesc")}</span>
                </span>
                <FaExternalLinkAlt
                  size={11}
                  className="ts-contact-ext"
                  aria-hidden="true"
                />
              </a>
            )}

            {CONTACT_CONFIG.zaloUrl && (
              <a
                href={CONTACT_CONFIG.zaloUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ts-contact-link ts-contact-item"
              >
                <span className="ts-contact-icon is-zalo" aria-hidden="true">
                  <FaCommentDots size={14} />
                </span>
                <span className="ts-contact-text">
                  <strong>Zalo</strong>
                  <span>{t("floatingSupport.chatDirectDesc")}</span>
                </span>
                <FaExternalLinkAlt
                  size={11}
                  className="ts-contact-ext"
                  aria-hidden="true"
                />
              </a>
            )}

            {CONTACT_CONFIG.facebookUrl && (
              <a
                href={CONTACT_CONFIG.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ts-contact-link ts-contact-item"
              >
                <span className="ts-contact-icon is-fb" aria-hidden="true">
                  <FaFacebookMessenger size={14} />
                </span>
                <span className="ts-contact-text">
                  <strong>Facebook</strong>
                  <span>{t("floatingSupport.chatDirectDesc")}</span>
                </span>
                <FaExternalLinkAlt
                  size={11}
                  className="ts-contact-ext"
                  aria-hidden="true"
                />
              </a>
            )}

            {CONTACT_CONFIG.telegramUrl && (
              <a
                href={CONTACT_CONFIG.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ts-contact-link ts-contact-item"
              >
                <span className="ts-contact-icon is-tg" aria-hidden="true">
                  <FaPaperPlane size={13} />
                </span>
                <span className="ts-contact-text">
                  <strong>Telegram</strong>
                  <span>{t("floatingSupport.chatDirectDesc")}</span>
                </span>
                <FaExternalLinkAlt
                  size={11}
                  className="ts-contact-ext"
                  aria-hidden="true"
                />
              </a>
            )}
          </div>

          <div className="ts-contact-foot">
            <button
              type="button"
              className="ts-btn ts-btn-accent ts-contact-ai-cta"
              onClick={(e) => handleOpenAi(e.currentTarget)}
            >
              <FaRobot size={13} aria-hidden="true" />
              <span>{t("floatingSupport.askAiNow")}</span>
            </button>
            <Link
              to="/guide"
              className="ts-contact-guide-link"
              onClick={() => setContactOpen(false)}
            >
              <FaBookOpen size={12} aria-hidden="true" />
              <span>{t("floatingSupport.viewGuide")}</span>
            </Link>
          </div>
        </section>
      )}

      {/* Top Floating Button: Trợ lý AI */}
      <button
        type="button"
        className="ts-fab-btn ts-fab-ai"
        onClick={(e) => handleOpenAi(e.currentTarget)}
        aria-label={t("floatingSupport.aiFabAria")}
        title={t("floatingSupport.aiFabAria")}
      >
        <FaRobot size={20} aria-hidden="true" />
        <span>{t("floatingSupport.aiFabLabel")}</span>
      </button>

      {/* Bottom Floating Button: Liên hệ */}
      <button
        ref={contactBtnRef}
        type="button"
        className={`ts-fab-btn ts-fab-contact${contactOpen ? " is-open" : ""}`}
        onClick={() => setContactOpen((prev) => !prev)}
        aria-label={t("floatingSupport.contactFabAria")}
        aria-expanded={contactOpen}
        aria-controls="ts-contact-popover"
        title={t("floatingSupport.contactFabAria")}
      >
        {contactOpen ? (
          <FaTimes size={19} aria-hidden="true" />
        ) : (
          <FaCommentDots size={19} aria-hidden="true" />
        )}
        <span>{t("floatingSupport.contactFabLabel")}</span>
      </button>
    </div>
  );
}
