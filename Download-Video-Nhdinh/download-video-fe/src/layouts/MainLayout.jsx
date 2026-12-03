import { useEffect, useState } from "react";
import { FaDownload, FaMoon, FaSun } from "react-icons/fa";
import { Link, NavLink } from "react-router-dom";
import "./MainLayout.scss";

const destinations = [
  ["Trang chủ", "/"],
  ["TikTok", "/download/tiktok"],
  ["Facebook", "/download/facebook"],
  ["Instagram", "/download/instagram"],
];

export default function MainLayout({ children }) {
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem("theme:darkMode");
      if (saved !== null) return saved === "true";
    } catch {
      /* Storage can be disabled. */
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useEffect(() => {
    document.body.classList.toggle("dark-mode", dark);
    try {
      localStorage.setItem("theme:darkMode", JSON.stringify(dark));
    } catch {
      /* Optional preference. */
    }
  }, [dark]);

  return (
    <div className={"vd-shell" + (dark ? " dark-mode" : "")}>
      <a className="vd-skip" href="#vd-content">
        Đến nội dung chính
      </a>
      <header className="vd-bar">
        <div className="vd-wrap vd-bar-inner">
          <Link className="vd-brand" to="/">
            <span>
              <FaDownload />
            </span>
            Nhdinh<span className="vd-word">Downloader</span>
          </Link>
          <nav aria-label="Điều hướng chính">
            {destinations.map(([name, path]) => (
              <NavLink end key={path} to={path}>
                {name}
              </NavLink>
            ))}
          </nav>
          <button
            className="vd-theme"
            onClick={() => setDark(!dark)}
            aria-label={dark ? "Dùng giao diện sáng" : "Dùng giao diện tối"}
          >
            {dark ? <FaSun /> : <FaMoon />}
          </button>
        </div>
      </header>
      <main id="vd-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="vd-wrap vd-foot">
        <span>© {new Date().getFullYear()} Nhdinh Downloader</span>
        <Link to="/guide">Hướng dẫn tải video ↗</Link>
      </footer>
    </div>
  );
}
