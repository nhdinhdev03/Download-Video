import { FaArrowUp } from "react-icons/fa";
import { useI18n } from "../../i18n/I18nContext";

/**
 * Smooth Back-To-Top button that respects `prefers-reduced-motion`.
 */
export default function BackToTop({ className = "" }) {
  const { t } = useI18n();

  const handleClick = () => {
    if (typeof window === "undefined") return;
    const reduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
      document.documentElement.dataset.perf === "lite";

    window.scrollTo?.({
      top: 0,
      behavior: reduced ? "auto" : "smooth",
    });
  };

  return (
    <button
      type="button"
      className={`ts-back-to-top${className ? ` ${className}` : ""}`}
      onClick={handleClick}
      aria-label={t("footer.backToTopAria")}
      title={t("footer.backToTop")}
    >
      <FaArrowUp size={11} className="ts-back-to-top-icon" aria-hidden="true" />
      <span>{t("footer.backToTop")}</span>
    </button>
  );
}
