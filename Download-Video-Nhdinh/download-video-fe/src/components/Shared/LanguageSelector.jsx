import { useEffect, useId, useRef, useState } from "react";
import { LuCheck, LuChevronDown, LuGlobe } from "react-icons/lu";
import { useI18n } from "../../i18n/I18nContext";

/**
 * Reusable accessible Language Selector shared by Header and Footer.
 * - `variant="header"`: compact pill (`VI`) with downward menu & `nav.changeLanguage` aria-label.
 * - `variant="footer"`: full native name (`Tiếng Việt`) with upward menu & `footer.languageLabel` aria-label.
 */
export default function LanguageSelector({
  variant = "header",
  placement = "down",
  open: controlledOpen,
  onOpenChange,
  className = "",
}) {
  const { lang, setLang, preloadLang, language, languages, t } = useI18n();
  const [internalOpen, setInternalOpen] = useState(false);
  const anchorRef = useRef(null);
  const triggerRef = useRef(null);
  const menuId = useId();

  const isControlled = typeof controlledOpen === "boolean";
  const open = isControlled ? controlledOpen : internalOpen;

  const setOpen = (next) => {
    const value = typeof next === "function" ? next(open) : next;
    if (!isControlled) setInternalOpen(value);
    onOpenChange?.(value);
  };

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus?.();
      }
    };

    const onPointerDown = (e) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target)) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  const handleMenuKeyDown = (e) => {
    const items = Array.from(
      anchorRef.current?.querySelectorAll('[role="menuitemradio"]') || []
    );
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const isFooter = variant === "footer";
  const label = isFooter ? language.nativeName : language.short;
  const ariaLabel = isFooter ? t("footer.languageLabel") : t("nav.changeLanguage");

  return (
    <div
      className={`ts-lang-anchor${isFooter ? " is-footer" : ""}${
        className ? ` ${className}` : ""
      }`}
      ref={anchorRef}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`ts-lang-btn${isFooter ? " is-footer" : ""}${
          open ? " is-open" : ""
        }`}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`${label} — ${ariaLabel}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        title={`${t("nav.languageHeading")}: ${language.nativeName}`}
      >
        <LuGlobe size={17} aria-hidden="true" />
        <span>{label}</span>
        {isFooter && (
          <LuChevronDown
            size={10}
            className={`ts-lang-caret${open ? " is-open" : ""}`}
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div
          id={menuId}
          className={`ts-lang-popover${
            placement === "up" ? " is-placement-up" : ""
          }`}
          role="menu"
          aria-label={t("nav.languageHeading")}
          onKeyDown={handleMenuKeyDown}
        >
          <p className="ts-palette-heading">{t("nav.languageHeading")}</p>
          {languages.map((item) => {
            const active = item.code === lang;
            return (
              <button
                key={item.code}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={
                  "ts-palette-option ts-lang-option" +
                  (active ? " is-active" : "")
                }
                onMouseEnter={() => preloadLang(item.code)}
                onFocus={() => preloadLang(item.code)}
                onClick={() => {
                  setLang(item.code);
                  setOpen(false);
                  triggerRef.current?.focus?.();
                }}
              >
                <span className="ts-lang-code">{item.short}</span>
                <span className="ts-palette-name">{item.nativeName}</span>
                {active && (
                  <LuCheck
                    size={11}
                    className="ts-palette-check"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
