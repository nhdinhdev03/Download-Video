import { useEffect, useState } from "react";
import {
  FaArrowRight,
  FaBars,
  FaDownload,
  FaMoon,
  FaSun,
  FaTimes,
} from "react-icons/fa";
import { Link, NavLink, useLocation } from "react-router-dom";
import "./MainLayout.scss";

const navItems = [
  ["Trang chủ", "/"],
  ["TikTok", "/download/tiktok"],
  ["Facebook", "/download/facebook"],
  ["Instagram", "/download/instagram"],
  ["Hướng dẫn", "/guide"],
];

export default function MainLayout({ children }) {
  const location = useLocation();
  const isHeroRoute = location.pathname === "/";

  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem("theme:darkMode");
      if (saved !== null) return saved === "true";
    } catch {
      /* Storage can be disabled. */
    }
    return false;
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [pastHero, setPastHero] = useState(false);

  // Sync dark mode class & localStorage
  useEffect(() => {
    document.body.classList.toggle("dark-mode", dark);
    try {
      localStorage.setItem("theme:darkMode", JSON.stringify(dark));
    } catch {
      /* Optional preference. */
    }
  }, [dark]);

  // Scroll to top & close mobile drawer on route change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setMenuOpen(false);
  }, [location.pathname]);

  // Adaptive navbar surface when scrolling past hero on homepage
  useEffect(() => {
    if (!isHeroRoute) {
      setPastHero(true);
      return;
    }
    const handleScroll = () => {
      setPastHero(window.scrollY > 520);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isHeroRoute]);

  // Auto-close mobile drawer on resize to desktop or Escape key
  useEffect(() => {
    const mq = window.matchMedia?.("(min-width: 761px)");
    const handleMedia = (e) => {
      if (e.matches) setMenuOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    mq?.addEventListener?.("change", handleMedia);
    window.addEventListener("keydown", handleKey);
    return () => {
      mq?.removeEventListener?.("change", handleMedia);
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  const navOnLight = !dark && (!isHeroRoute || pastHero);

  return (
    <div className={"ts-shell" + (dark ? " dark-mode" : "")}>
      <a className="ts-skip" href="#vd-content">
        Đến nội dung chính
      </a>

      <header className="ts-nav-host">
        <div
          className={
            "ts-nav" +
            (navOnLight ? " on-light" : "") +
            (menuOpen ? " is-open" : "")
          }
        >
          <Link className="ts-brand" to="/" aria-label="Nhdinh Downloader">
            <span className="ts-brand-mark" aria-hidden="true">
              <FaDownload />
            </span>
            <span className="ts-brand-name">Nhdinh</span>
          </Link>

          <nav className="ts-nav-links" aria-label="Điều hướng chính">
            {navItems.map(([label, path]) => (
              <NavLink end={path === "/"} key={path} to={path}>
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="ts-nav-right">
            <button
              type="button"
              className="ts-icon-btn"
              onClick={() => setDark((prev) => !prev)}
              aria-label={dark ? "Chuyển giao diện sáng" : "Chuyển giao diện tối"}
              title={dark ? "Giao diện sáng" : "Giao diện tối"}
            >
              {dark ? <FaSun /> : <FaMoon />}
            </button>

            <Link className="ts-nav-cta" to="/download/tiktok">
              <span>Tải ngay</span>
              <FaArrowRight size={11} aria-hidden="true" />
            </Link>

            <button
              type="button"
              className="ts-menu-btn"
              aria-label={menuOpen ? "Đóng menu" : "Mở menu"}
              aria-expanded={menuOpen}
              aria-controls="ts-mobile-drawer"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? <FaTimes /> : <FaBars />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <>
            <div
              className="ts-drawer-backdrop"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              id="ts-mobile-drawer"
              className={"ts-mobile-drawer" + (navOnLight ? " on-light" : "")}
              role="dialog"
              aria-label="Menu di động"
            >
              <nav className="ts-mobile-links" aria-label="Điều hướng di động">
                {navItems.map(([label, path]) => (
                  <NavLink
                    end={path === "/"}
                    key={path}
                    to={path}
                    onClick={() => setMenuOpen(false)}
                  >
                    {label}
                  </NavLink>
                ))}
              </nav>
              <div className="ts-mobile-foot">
                <Link
                  className="ts-btn ts-btn-ember"
                  to="/download/tiktok"
                  onClick={() => setMenuOpen(false)}
                >
                  <FaDownload />
                  Bắt đầu tải video
                </Link>
              </div>
            </div>
          </>
        )}
      </header>

      <main id="vd-content" tabIndex={-1} className="ts-main">
        {children}
      </main>

      <footer className="ts-footer">
        <div
          className={
            "ts-footer-dusk" + (isHeroRoute ? " is-subtle" : "")
          }
          aria-hidden="true"
        />

        <div className="ts-footer-body">
          <div className="ts-wrap ts-footer-grid">
            <div className="ts-foot-cta">
              <p className="ts-foot-eyebrow">Nhdinh Downloader</p>
              <h2>Lưu giữ video yêu thích chỉ với một liên kết.</h2>
              <p className="ts-foot-desc">
                Hoạt động mượt mà trên máy tính và điện thoại. Không cần cài đặt
                phần mềm, không quảng cáo bật lên.
              </p>
              <div className="ts-foot-actions">
                <Link className="ts-foot-pill" to="/download/tiktok">
                  Mở trình tải TikTok <FaArrowRight size={12} />
                </Link>
                <Link className="ts-foot-ghost" to="/guide">
                  Xem hướng dẫn
                </Link>
              </div>
            </div>

            <div className="ts-foot-cols">
              <nav aria-label="Nền tảng hỗ trợ" className="ts-foot-col">
                <h3>Nền tảng</h3>
                <ul>
                  <li>
                    <Link to="/download/tiktok">TikTok</Link>
                  </li>
                  <li>
                    <Link to="/download/facebook">Facebook</Link>
                  </li>
                  <li>
                    <Link to="/download/instagram">Instagram Reels</Link>
                  </li>
                  <li>
                    <Link to="/download/youtube">YouTube (Sắp ra mắt)</Link>
                  </li>
                  <li>
                    <Link to="/download/twitter">X / Twitter (Sắp ra mắt)</Link>
                  </li>
                  <li>
                    <Link to="/download/threads">Threads (Sắp ra mắt)</Link>
                  </li>
                </ul>
              </nav>

              <nav aria-label="Tài nguyên" className="ts-foot-col">
                <h3>Tài nguyên</h3>
                <ul>
                  <li>
                    <Link to="/">Trang chủ</Link>
                  </li>
                  <li>
                    <Link to="/guide">Hướng dẫn sử dụng</Link>
                  </li>
                  <li>
                    <Link to="/guide#luu-y">Lưu ý bản quyền</Link>
                  </li>
                </ul>
              </nav>
            </div>
          </div>

          <div className="ts-wrap ts-foot-meta">
            <span>© {new Date().getFullYear()} Nhdinh Downloader</span>
            <span>
              Chỉ sử dụng cho mục đích cá nhân. Không lưu trữ nội dung người dùng.
            </span>
          </div>

          <div className="ts-wordmark-wrap" aria-hidden="true">
            <div className="ts-fs-glow" />
            <div className="ts-fs-word">
              <span>Nhdinh</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
