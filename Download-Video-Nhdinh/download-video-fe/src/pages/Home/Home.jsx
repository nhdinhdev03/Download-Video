import {
  FaArrowRight,
  FaAt,
  FaFacebook,
  FaInstagram,
  FaTiktok,
  FaTwitter,
  FaYoutube,
} from "react-icons/fa";
import { Link } from "react-router-dom";
import "./Home.scss";

const tools = [
  ["TikTok", "tiktok", FaTiktok, "Video ngắn"],
  ["Facebook", "facebook", FaFacebook, "Video và Reels"],
  ["Instagram", "instagram", FaInstagram, "Reels và bài đăng"],
];
export default function Home() {
  return (
    <div className="vd-wrap vd-home">
      <section className="vd-cover" aria-labelledby="vd-title">
        <div className="vd-cover-copy">
          <h1 id="vd-title">
            Tải video
            <br />
            <em>về máy.</em>
          </h1>
          <p>Chọn nền tảng, dán liên kết và lưu video bạn muốn giữ lại.</p>
          <a href="#vd-tools" className="vd-button vd-bright">
            Chọn nền tảng <FaArrowRight />
          </a>
        </div>
        <div className="vd-print" aria-hidden="true">
          <div className="vd-disc">
            <i />
          </div>
          <div className="vd-spindle" />
        </div>
      </section>
      <section
        className="vd-directory"
        id="vd-tools"
        aria-labelledby="vd-tool-title"
      >
        <h2 id="vd-tool-title">Công cụ tải video</h2>
        <div className="vd-tools">
          {tools.map(([name, slug, Icon, desc]) => (
            <Link
              to={"/download/" + slug}
              key={slug}
              className={"vd-tool vd-" + slug}
            >
              <span className="vd-platform">
                <Icon />
              </span>
              <span>
                <strong>{name}</strong>
                <small>{desc}</small>
              </span>
              <FaArrowRight className="vd-arrow" />
            </Link>
          ))}
        </div>
        <div className="vd-soon">
          <span>Sắp ra mắt</span>
          <span>
            <FaAt /> Threads
          </span>
          <span>
            <FaTwitter /> X (Twitter)
          </span>
          <span>
            <FaYoutube /> YouTube
          </span>
        </div>
      </section>
    </div>
  );
}
