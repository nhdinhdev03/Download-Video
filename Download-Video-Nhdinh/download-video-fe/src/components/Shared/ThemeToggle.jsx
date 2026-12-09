import { FaMoon, FaSun } from "react-icons/fa";
import { useI18n } from "../../i18n/I18nContext";

/**
 * Reusable accessible Light/Dark mode toggle button.
 * Preserves exact aria-label tokens (`nav.switchToDark` / `nav.switchToLight`).
 */
export default function ThemeToggle({ dark, onToggle, className = "" }) {
  const { t } = useI18n();
  const label = dark ? t("nav.switchToLight") : t("nav.switchToDark");
  const title = dark ? t("nav.lightModeTitle") : t("nav.darkModeTitle");

  return (
    <button
      type="button"
      className={`ts-icon-btn ts-theme-toggle${dark ? " is-dark" : ""}${
        className ? ` ${className}` : ""
      }`}
      onClick={onToggle}
      aria-label={label}
      aria-pressed={dark}
      title={title}
    >
      <span className="ts-theme-icon" aria-hidden="true">
        {dark ? <FaSun size={14} /> : <FaMoon size={14} />}
      </span>
    </button>
  );
}
