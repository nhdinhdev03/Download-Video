import { useCallback, useEffect, useRef, useState } from "react";
import { APP_VERSION } from "../../config/navigation";
import { useI18n } from "../../i18n/I18nContext";
import { emitPlatformEvent } from "../../shared/services/platformBus";
import { getCachedServerHealth } from "../../utils/api";
import BackToTop from "../Shared/BackToTop";
import LanguageSelector from "../Shared/LanguageSelector";
import FooterBrand from "./FooterBrand";
import FooterLinks from "./FooterLinks";
import "./Footer.scss";

/**
 * Production-Ready Enterprise / SaaS Footer:
 * - 5-group Desktop Grid (Brand, Platforms, Features, Support, Legal) -> Mobile Accordions
 * - One-shot IntersectionObserver reveal + lazy real System Status via `/api/health`
 * - Bottom bar with dynamic year, package version, real System Status, Language Selector & Back To Top
 */
export default function Footer({
  onOpenAi,
  onTogglePerformance,
  onOpenCopyright,
}) {
  const { t } = useI18n();
  const footerRef = useRef(null);
  const [revealed, setRevealed] = useState(
    () => typeof IntersectionObserver === "undefined"
  );
  const [status, setStatus] = useState("checking"); // "checking" | "online" | "degraded" | "offline"

  // Observe footer entry into viewport for subtle 1-shot reveal AND lazy health check
  useEffect(() => {
    const el = footerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { rootMargin: "160px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Query real backend `/api/health` ONCE when footer approaches viewport (60s shared cache)
  useEffect(() => {
    if (!revealed) return undefined;
    let active = true;
    const controller = new AbortController();

    getCachedServerHealth(controller.signal)
      .then((data) => {
        if (!active) return;
        if (data && data.ok !== false) {
          setStatus(data.ffmpeg === false ? "degraded" : "online");
        } else {
          setStatus("degraded");
        }
      })
      .catch(() => {
        if (!active) return;
        setStatus("offline");
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [revealed]);

  const handleAction = useCallback(
    (action, triggerEl) => {
      if (action === "open-ai") {
        onOpenAi?.(triggerEl);
      } else if (action === "open-performance") {
        onTogglePerformance?.(triggerEl);
      } else if (action === "open-contact") {
        emitPlatformEvent("contact:open");
      } else if (action === "open-copyright") {
        onOpenCopyright?.();
      }
    },
    [onOpenAi, onTogglePerformance, onOpenCopyright]
  );

  const statusText =
    status === "online"
      ? t("footer.statusOnline")
      : status === "degraded"
      ? t("footer.statusDegraded")
      : status === "offline"
      ? t("footer.statusOffline")
      : t("footer.statusChecking");

  return (
    <footer
      ref={footerRef}
      className={"ts-footer" + (revealed ? " is-visible" : "")}
    >
      <div className="ts-footer-accent-line" aria-hidden="true" />

      <div className="ts-wrap ts-footer-grid">
        <FooterBrand />
        <FooterLinks onAction={handleAction} />
      </div>

      <div className="ts-wrap ts-foot-bottom">
        <div className="ts-foot-meta-left">
          <span className="ts-foot-copy">
            © {new Date().getFullYear()} Nhdinh Downloader
          </span>
          <span className="ts-foot-version" title={t("footer.versionTitle")}>
            {APP_VERSION}
          </span>
          <span
            className={`ts-foot-status is-${status}`}
            data-status={status}
            aria-label={`${t("footer.statusTitle")}: ${statusText}`}
            title={t("footer.statusTitle")}
          >
            <span className="ts-foot-status-dot" aria-hidden="true" />
            <span>{statusText}</span>
          </span>
        </div>

        <div className="ts-foot-meta-right">
          <LanguageSelector variant="footer" placement="up" />
          <BackToTop />
        </div>
      </div>

      <div className="ts-wrap ts-foot-disclaimer">
        <span>{t("footer.disclaimer")}</span>
      </div>
    </footer>
  );
}
