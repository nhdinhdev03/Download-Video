import {
  FaArrowRight,
  FaFacebook,
  FaInstagram,
  FaTiktok,
} from "react-icons/fa";
import { Link } from "react-router-dom";
import "../DownloaderShell/DownloaderShell.scss";

export default function ComingSoonDownloader({
  platformId,
  name,
  icon: Icon,
  description,
}) {
  return (
    <div
      className="ts-wrap-narrow ts-dl-page ts-fade-up"
      data-platform={platformId}
    >
      <div className="ts-dl-aura" aria-hidden="true" />
      <section className="ts-surface ts-soon-card" aria-labelledby="ts-soon-title">
        <div
          className={`ts-dl-badge ts-dl-badge-${platformId} ts-soon-icon`}
          aria-hidden="true"
        >
          <Icon />
        </div>
        <div style={{ marginTop: 14 }}>
          <span className="ts-chip ts-chip-accent">Sắp ra mắt</span>
        </div>
        <h1 id="ts-soon-title">Tải video {name} đang được hoàn thiện</h1>
        <p>{description}</p>

        <div className="ts-soon-actions">
          <Link to="/download/tiktok" className="ts-btn ts-btn-dark">
            <FaTiktok aria-hidden="true" />
            <span>TikTok</span>
          </Link>
          <Link to="/download/facebook" className="ts-btn ts-btn-light">
            <FaFacebook aria-hidden="true" />
            <span>Facebook</span>
          </Link>
          <Link to="/download/instagram" className="ts-btn ts-btn-light">
            <FaInstagram aria-hidden="true" />
            <span>Instagram</span>
          </Link>
          <Link to="/guide" className="ts-btn ts-btn-ghost">
            <span>Xem hướng dẫn</span>
            <FaArrowRight size={12} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
