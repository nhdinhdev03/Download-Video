import {
  FaArrowRight,
  FaCompass,
  FaHistory,
  FaRobot,
  FaTachometerAlt,
} from "react-icons/fa";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  HEADER_TOOL_ITEMS,
  PLATFORM_NAV_ITEMS,
} from "../../config/navigation";
import { useI18n } from "../../i18n/I18nContext";
import NavigationDropdown from "./NavigationDropdown";

const TOOL_ICONS = {
  history: FaHistory,
  robot: FaRobot,
  tachometer: FaTachometerAlt,
  compass: FaCompass,
};

/**
 * Desktop-only primary navigation bar:
 * [Trang chủ] [Nền tảng ▾] [Công cụ ▾] [Hướng dẫn]
 * Mounted strictly on desktop viewports so duplicate mobile/desktop menus never coexist.
 */
export default function DesktopNavigation({
  openMenu,
  setOpenMenu,
  onToolAction,
}) {
  const { pathname } = useLocation();
  const { dict, t } = useI18n();

  const isPlatformRoute = pathname.startsWith("/download/");

  const closeMenu = () => setOpenMenu(null);

  return (
    <nav className="ts-nav-desktop" aria-label={t("nav.mainNav")}>
      <NavLink
        end
        to="/"
        className={({ isActive }) =>
          "ts-nav-item" + (isActive ? " is-active" : "")
        }
        onClick={closeMenu}
      >
        {t("nav.home")}
      </NavLink>

      <NavigationDropdown
        label={t("nav.platforms")}
        isOpen={openMenu === "platforms"}
        onOpenChange={(next) => setOpenMenu((prev) => next ? "platforms" : prev === "platforms" ? null : prev)}
        isActive={isPlatformRoute}
        widthClass="is-wide"
      >
        <p className="ts-nav-dd-heading">{t("nav.platformsMenuTitle")}</p>
        <div className="ts-nav-dd-list">
          {PLATFORM_NAV_ITEMS.map((item) => {
            const Icon = item.Icon;
            const current = pathname === item.route;
            const badge = dict.platforms?.[item.id]?.badge;
            return (
              <Link
                key={item.id}
                to={item.route}
                role="menuitem"
                aria-current={current ? "page" : undefined}
                className={
                  "ts-nav-dd-link" + (current ? " is-current" : "")
                }
                onClick={closeMenu}
              >
                <span
                  className={`ts-nav-dd-emblem ts-dl-badge-${item.id}`}
                  aria-hidden="true"
                >
                  <Icon size={14} />
                </span>
                <span className="ts-nav-dd-copy">
                  <span className="ts-nav-dd-row">
                    <strong>{item.name}</strong>
                    {badge && <span className="ts-nav-dd-badge">{badge}</span>}
                  </span>
                  <span className="ts-nav-dd-meta">{item.specTag}</span>
                </span>
                <FaArrowRight
                  size={10}
                  className="ts-nav-dd-arrow"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      </NavigationDropdown>

      <NavigationDropdown
        label={t("nav.tools")}
        isOpen={openMenu === "tools"}
        onOpenChange={(next) => setOpenMenu((prev) => next ? "tools" : prev === "tools" ? null : prev)}
        widthClass="is-medium"
      >
        <p className="ts-nav-dd-heading">{t("nav.toolsMenuTitle")}</p>
        <div className="ts-nav-dd-list">
          {HEADER_TOOL_ITEMS.map((item) => {
            const Icon = TOOL_ICONS[item.iconName] || FaCompass;
            if (item.to) {
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  role="menuitem"
                  className="ts-nav-dd-link"
                  onClick={closeMenu}
                >
                  <span className="ts-nav-dd-tool-icon" aria-hidden="true">
                    <Icon size={13} />
                  </span>
                  <span className="ts-nav-dd-copy">
                    <strong>{t(item.labelKey)}</strong>
                    <span className="ts-nav-dd-meta">{t(item.descKey)}</span>
                  </span>
                </Link>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                className="ts-nav-dd-link"
                onClick={(e) => {
                  closeMenu();
                  onToolAction(item.action, e.currentTarget);
                }}
              >
                <span className="ts-nav-dd-tool-icon" aria-hidden="true">
                  <Icon size={13} />
                </span>
                <span className="ts-nav-dd-copy">
                  <strong>{t(item.labelKey)}</strong>
                  <span className="ts-nav-dd-meta">{t(item.descKey)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </NavigationDropdown>

      <NavLink
        to="/guide"
        className={({ isActive }) =>
          "ts-nav-item" + (isActive ? " is-active" : "")
        }
        onClick={closeMenu}
      >
        {t("nav.guide")}
      </NavLink>
    </nav>
  );
}
