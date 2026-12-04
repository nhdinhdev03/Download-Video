import { useEffect, useRef, useState } from "react";
import {
  FaArrowRight,
  FaBars,
  FaCheck,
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
  ["CapCut", "/download/capcut"],
  ["Hướng dẫn", "/guide"],
];

export const PALETTES = [
  {
    id: "aurora",
    name: "Aurora",
    swatch: "linear-gradient(135deg, #6366f1 0%, #3b82f6 50%, #06b6d4 100%)",
    themeColor: "#070a19",
  },
  {
    id: "ember",
    name: "Hoàng hôn",
    swatch: "linear-gradient(135deg, #ff5b14 0%, #ff7a2e 55%, #f59e0b 100%)",
    themeColor: "#140a05",
  },
  {
    id: "emerald",
    name: "Ngọc lục bảo",
    swatch: "linear-gradient(135deg, #059669 0%, #10b981 55%, #06b6d4 100%)",
    themeColor: "#041511",
  },
  {
    id: "berry",
    name: "Hoa anh đào",
    swatch: "linear-gradient(135deg, #e11d48 0%, #f43f5e 55%, #f97316 100%)",
    themeColor: "#170711",
  },
  {
    id: "cobalt",
    name: "Đại dương",
    swatch: "linear-gradient(135deg, #2563eb 0%, #0ea5e9 55%, #38bdf8 100%)",
    themeColor: "#050c1f",
  },
];

const ROUTE_TITLES = {
  "/": "Nhdinh Downloader — Tải video TikTok, Facebook, Instagram, CapCut",
  "/download/tiktok": "Tải video TikTok — Nhdinh Downloader",
  "/download/facebook": "Tải video Facebook — Nhdinh Downloader",
  "/download/instagram": "Tải video Instagram — Nhdinh Downloader",
  "/download/capcut": "Tải video CapCut không logo — Nhdinh Downloader",
  "/guide": "Hướng dẫn sử dụng — Nhdinh Downloader",
};

const VALID_PALETTE_IDS = new Set(PALETTES.map((p) => p.id));

export default function MainLayout({ children }) {
  const location = useLocation();
  const isHeroRoute = location.pathname === "/";
  const paletteRef = useRef(null);

  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem("theme:darkMode");
      if (saved !== null) return saved === "true";
    } catch {
      /* Storage can be disabled. */
    }
    return false;
  });

  const [palette, setPalette] = useState(() => {
    try {
      const saved = localStorage.getItem("theme:palette");
      if (saved && VALID_PALETTE_IDS.has(saved)) return saved;
    } catch {
      /* Storage can be disabled. */
    }
    return "aurora";
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pastHero, setPastHero] = useState(false);

  const activePalette =
    PALETTES.find((p) => p.id === palette) || PALETTES[0];

  // Sync dark mode class & localStorage
  useEffect(() => {
    document.body.classList.toggle("dark-mode", dark);
    try {
      localStorage.setItem("theme:darkMode", JSON.stringify(dark));
    } catch {
      /* Optional preference. */
    }
  }, [dark]);

  // Sync palette attribute, localStorage & theme-color meta
  useEffect(() => {
    document.documentElement.dataset.palette = palette;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && activePalette) {
      meta.setAttribute("content", activePalette.themeColor);
    }
    try {
      localStorage.setItem("theme:palette", palette);
    } catch {
      /* Optional preference. */
    }
  }, [palette, activePalette]);

  // Scroll to top, update page title & close menus on route change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setMenuOpen(false);
    setPaletteOpen(false);
    document.title =
      ROUTE_TITLES[location.pathname] ||
      "Không tìm thấy trang — Nhdinh Downloader";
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

  // Auto-close mobile drawer on resize, Escape key, or outside click for palette popover
  useEffect(() => {
    const mq = window.matchMedia?.("(min-width: 821px)");
    const handleMedia = (e) => {
      if (e.matches) setMenuOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setPaletteOpen(false);
      }
    };
    const handlePointerDown = (e) => {
      if (paletteRef.current && !paletteRef.current.contains(e.target)) {
        setPaletteOpen(false);
      }
    };
    mq?.addEventListener?.("change", handleMedia);
    window.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      mq?.removeEventListener?.("change", handleMedia);
      window.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, []);

  const navOnLight = !dark && (!isHeroRoute || pastHero);

  return (
    <div
      className={"ts-shell" + (dark ? " dark-mode" : "")}
      data-palette={palette}
    >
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
            {/* Live Color Palette Switcher */}
            <div className="ts-palette-anchor" ref={paletteRef}>
              <button
                type="button"
                className="ts-icon-btn ts-palette-btn"
                onClick={() => setPaletteOpen((prev) => !prev)}
                aria-label="Đổi bảng màu"
                aria-haspopup="menu"
                aria-expanded={paletteOpen}
                title={`Bảng màu: ${activePalette.name}`}
              >
                <span
                  className="ts-palette-orb"
                  style={{ background: activePalette.swatch }}
                  aria-hidden="true"
                />
              </button>

              {paletteOpen && (
                <div
                  className={
                    "ts-palette-popover" + (navOnLight ? " on-light" : "")
                  }
                  role="menu"
                  aria-label="Chọn bảng màu giao diện"
                >
                  <p className="ts-palette-heading">Bảng màu</p>
                  {PALETTES.map((item) => {
                    const active = item.id === palette;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        className={
                          "ts-palette-option" + (active ? " is-active" : "")
                        }
                        onClick={() => {
                          setPalette(item.id);
                          setPaletteOpen(false);
                        }}
                      >
                        <span
                          className="ts-palette-dot"
                          style={{ background: item.swatch }}
                          aria-hidden="true"
                        />
                        <span className="ts-palette-name">{item.name}</span>
                        {active && (
                          <FaCheck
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

              <div className="ts-mobile-palettes">
                <span className="ts-mobile-pal-label">Bảng màu</span>
                <div className="ts-mobile-swatches">
                  {PALETTES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={
                        "ts-mobile-swatch" +
                        (item.id === palette ? " is-active" : "")
                      }
                      style={{ background: item.swatch }}
                      aria-label={`Chọn bảng màu ${item.name}`}
                      aria-pressed={item.id === palette}
                      onClick={() => setPalette(item.id)}
                    />
                  ))}
                </div>
              </div>

              <div className="ts-mobile-foot">
                <Link
                  className="ts-btn ts-btn-accent"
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
          className={"ts-footer-dusk" + (isHeroRoute ? " is-subtle" : "")}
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
                    <Link to="/download/instagram">Instagram</Link>
                  </li>
                  <li>
                    <Link to="/download/capcut">CapCut (Không logo)</Link>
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
