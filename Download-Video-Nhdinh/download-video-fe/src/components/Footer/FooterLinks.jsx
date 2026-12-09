import { useState } from "react";
import { FaChevronDown, FaExternalLinkAlt } from "react-icons/fa";
import { Link } from "react-router-dom";
import {
  FOOTER_FEATURE_ITEMS,
  FOOTER_LEGAL_ITEMS,
  FOOTER_SUPPORT_ITEMS,
  PLATFORM_NAV_ITEMS,
} from "../../config/navigation";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useI18n } from "../../i18n/I18nContext";

function FooterColumn({
  id,
  title,
  items,
  isAccordion,
  isOpen,
  onToggle,
  onAction,
}) {
  const { t } = useI18n();
  const panelId = `ts-foot-panel-${id}`;
  const expanded = !isAccordion || isOpen;

  return (
    <nav
      aria-label={title}
      className={
        "ts-foot-col" +
        (isAccordion ? " is-accordion" : "") +
        (expanded ? " is-open" : "")
      }
    >
      {isAccordion ? (
        <h3 className="ts-foot-heading-wrap">
          <button
            type="button"
            className="ts-foot-acc-trigger"
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={onToggle}
          >
            <span>{title}</span>
            <FaChevronDown
              size={11}
              className="ts-foot-acc-caret"
              aria-hidden="true"
            />
          </button>
        </h3>
      ) : (
        <h3 className="ts-foot-heading">{title}</h3>
      )}

      <div
        id={panelId}
        className="ts-foot-collapse"
        aria-hidden={isAccordion ? !isOpen : undefined}
      >
        <ul className="ts-foot-list">
          {items.map((item) => {
            const label = item.labelKey ? t(item.labelKey) : item.label;
            const tabIndex = isAccordion && !isOpen ? -1 : undefined;

            if (item.action) {
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="ts-foot-link"
                    tabIndex={tabIndex}
                    onClick={(e) => onAction(item.action, e.currentTarget)}
                  >
                    <span>{label}</span>
                  </button>
                </li>
              );
            }

            if (item.external) {
              return (
                <li key={item.id}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ts-foot-link"
                    tabIndex={tabIndex}
                  >
                    <span>{label}</span>
                    <FaExternalLinkAlt
                      size={10}
                      className="ts-foot-ext"
                      aria-hidden="true"
                    />
                  </a>
                </li>
              );
            }

            return (
              <li key={item.id}>
                <Link
                  to={item.to}
                  className="ts-foot-link"
                  tabIndex={tabIndex}
                >
                  <span>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

/**
 * Renders the 4 SaaS Footer link groups (Platforms, Features, Support, Legal)
 * from the shared navigation configuration. Automatically collapses into
 * smooth touch-friendly accordions on narrow mobile screens (<= 680px).
 */
export default function FooterLinks({ onAction }) {
  const { t } = useI18n();
  const isAccordion = useMediaQuery("(max-width: 680px)", false);
  const [openGroup, setOpenGroup] = useState("platforms");

  const platformItems = PLATFORM_NAV_ITEMS.map((item) => ({
    id: item.id,
    to: item.route,
    labelKey: item.footerLabelKey,
  }));

  const groups = [
    {
      id: "platforms",
      title: t("footer.platformsHeading"),
      items: platformItems,
    },
    {
      id: "features",
      title: t("footer.featuresHeading"),
      items: FOOTER_FEATURE_ITEMS,
    },
    {
      id: "support",
      title: t("footer.supportHeading"),
      items: FOOTER_SUPPORT_ITEMS,
    },
    {
      id: "legal",
      title: t("footer.legalHeading"),
      items: FOOTER_LEGAL_ITEMS,
    },
  ];

  return (
    <>
      {groups.map((group) => (
        <FooterColumn
          key={group.id}
          id={group.id}
          title={group.title}
          items={group.items}
          isAccordion={isAccordion}
          isOpen={openGroup === group.id}
          onToggle={() =>
            setOpenGroup((prev) => (prev === group.id ? null : group.id))
          }
          onAction={onAction}
        />
      ))}
    </>
  );
}
