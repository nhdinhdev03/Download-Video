import { useState } from "react";
import {
  FaArrowRight,
  FaCheck,
  FaCut,
  FaExclamationTriangle,
  FaFacebook,
  FaInstagram,
  FaRegCopy,
  FaTiktok,
} from "react-icons/fa";
import { Link } from "react-router-dom";
import "./Guide.scss";

const TOC_ITEMS = [
  { id: "buoc-1", label: "1. Sao chép liên kết" },
  { id: "buoc-2", label: "2. Dán & xem trước" },
  { id: "buoc-3", label: "3. Tải video về máy" },
  { id: "nen-tang", label: "Nền tảng hỗ trợ" },
  { id: "luu-y", label: "Lưu ý & bản quyền" },
];

const SAMPLE_LINK = "https://www.tiktok.com/@creator/video/7392018472910293";

const QUALITIES = [
  { id: "sd", label: "360p · Nhẹ", note: "Tiết kiệm dung lượng cho mạng yếu" },
  { id: "hd", label: "720p HD", note: "Cân bằng giữa độ nét và tốc độ tải" },
  {
    id: "fhd",
    label: "1080p Full HD",
    note: "Chất lượng gốc sắc nét nhất từ nền tảng",
  },
];

const SUPPORTED = [
  {
    name: "TikTok",
    slug: "tiktok",
    Icon: FaTiktok,
    rule: "tiktok.com · vm.tiktok.com",
    desc: "Video ngắn công khai, hỗ trợ xem trước trực tiếp.",
  },
  {
    name: "Facebook",
    slug: "facebook",
    Icon: FaFacebook,
    rule: "facebook.com/watch · fb.watch",
    desc: "Video Watch, Reels và bài đăng công khai.",
  },
  {
    name: "Instagram",
    slug: "instagram",
    Icon: FaInstagram,
    rule: "instagram.com/reel/ · /p/",
    desc: "Instagram Reels & bài đăng video công khai chất lượng cao.",
  },
  {
    name: "CapCut",
    slug: "capcut",
    Icon: FaCut,
    rule: "capcut.com/tv2/ · /template-detail/",
    desc: "Tải video mẫu CapCut gốc sạch không dính logo / watermark.",
  },
];

export default function Guide() {
  const [copied, setCopied] = useState(false);
  const [selectedQuality, setSelectedQuality] = useState("fhd");

  async function handleCopySample() {
    try {
      await navigator.clipboard.writeText(SAMPLE_LINK);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Clipboard unavailable */
    }
  }

  const activeQuality =
    QUALITIES.find((q) => q.id === selectedQuality) || QUALITIES[2];

  return (
    <div className="ts-wrap ts-guide-page ts-fade-up">
      <header className="ts-guide-head">
        <p className="ts-eyebrow">Hướng dẫn sử dụng</p>
        <h1>Cách tải video về máy trong 3 bước</h1>
        <p className="ts-lede">
          Quy trình gọn nhẹ dùng chung cho TikTok, Facebook và Instagram Reels —
          không cần cài đặt ứng dụng hay đăng nhập tài khoản.
        </p>
      </header>

      <div className="ts-guide-layout">
        {/* Main Editorial Content */}
        <div className="ts-guide-content">
          <section id="buoc-1" className="ts-surface ts-guide-card">
            <div className="ts-step-head">
              <span className="ts-step-num ts-step-1">01</span>
              <h2>Sao chép liên kết video</h2>
            </div>
            <p>
              Mở video bạn muốn lưu trên ứng dụng hoặc trình duyệt, nhấn vào nút{" "}
              <strong>Chia sẻ</strong> rồi chọn{" "}
              <strong>Sao chép liên kết</strong>. Đảm bảo bài đăng đang ở chế độ{" "}
              <em>Công khai</em>.
            </p>

            <div className="ts-code-copy">
              <code>{SAMPLE_LINK}</code>
              <button
                type="button"
                className="ts-code-copy-btn"
                onClick={handleCopySample}
                aria-label="Sao chép liên kết mẫu"
              >
                {copied ? <FaCheck size={13} /> : <FaRegCopy size={13} />}
                <span>{copied ? "Đã chép" : "Chép mẫu"}</span>
              </button>
            </div>
          </section>

          <section id="buoc-2" className="ts-surface ts-guide-card">
            <div className="ts-step-head">
              <span className="ts-step-num ts-step-2">02</span>
              <h2>Dán liên kết và xem trước</h2>
            </div>
            <p>
              Bạn có thể dán trực tiếp link vào{" "}
              <Link to="/">thanh tìm nhanh ở trang chủ</Link> để hệ thống tự nhận
              diện nền tảng, hoặc mở thẳng trang tải tương ứng rồi bấm{" "}
              <strong>Dán</strong> và <strong>Xem trước</strong>.
            </p>

            <div className="ts-demo-box" aria-hidden="true">
              <div className="ts-demo-input">
                <span>https://www.facebook.com/watch?v=...</span>
                <span className="ts-demo-btn">Xem trước</span>
              </div>
            </div>
          </section>

          <section id="buoc-3" className="ts-surface ts-guide-card">
            <div className="ts-step-head">
              <span className="ts-step-num ts-step-3">03</span>
              <h2>Tải video về thiết bị</h2>
            </div>
            <p>
              Nhấn <strong>Tải video</strong> và theo dõi thanh tiến trình thời
              gian thực. Khi hoàn tất 100%, trình duyệt sẽ tự động lưu tệp MP4
              hoặc hiển thị nút <strong>Lưu tệp về máy</strong>.
            </p>

            <div className="ts-quality-demo">
              <div
                className="ts-tabs"
                role="tablist"
                aria-label="Minh họa mức chất lượng"
              >
                {QUALITIES.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedQuality === q.id}
                    className="ts-tab"
                    onClick={() => setSelectedQuality(q.id)}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
              <p className="ts-quality-note">{activeQuality.note}</p>
            </div>
          </section>

          <section id="nen-tang" className="ts-surface ts-guide-card">
            <div className="ts-step-head">
              <span className="ts-step-num ts-step-4">04</span>
              <h2>Các nền tảng đang hỗ trợ</h2>
            </div>
            <p>Chọn nhanh công cụ bạn cần bên dưới để bắt đầu ngay:</p>

            <div className="ts-guide-platforms">
              {SUPPORTED.map(({ name, slug, Icon, rule, desc }) => (
                <Link
                  key={slug}
                  to={`/download/${slug}`}
                  className="ts-guide-plat-item"
                >
                  <span className={`ts-dl-badge ts-dl-badge-${slug}`}>
                    <Icon />
                  </span>
                  <div className="ts-guide-plat-text">
                    <strong>{name}</strong>
                    <code>{rule}</code>
                    <p>{desc}</p>
                  </div>
                  <FaArrowRight className="ts-guide-plat-arrow" size={13} />
                </Link>
              ))}
            </div>
          </section>

          <section id="luu-y" className="ts-surface ts-guide-card ts-guide-note">
            <div className="ts-step-head">
              <span className="ts-step-num ts-step-warn">
                <FaExclamationTriangle size={14} />
              </span>
              <h2>Lưu ý sử dụng & bản quyền</h2>
            </div>
            <ul>
              <li>
                Chỉ sử dụng công cụ để lưu trữ video cho mục đích cá nhân, học
                tập hoặc sao lưu nội dung của chính bạn.
              </li>
              <li>
                Tôn trọng quyền tác giả và điều khoản dịch vụ của từng nền tảng;
                không phát tán lại nội dung có bản quyền khi chưa được phép.
              </li>
              <li>
                Hệ thống không hỗ trợ tải video riêng tư, video trong nhóm kín
                hoặc nội dung yêu cầu đăng nhập tài khoản.
              </li>
            </ul>
          </section>
        </div>

        {/* Sticky Right Table of Contents */}
        <aside className="ts-guide-toc" aria-label="Mục lục trên trang">
          <div className="ts-toc-sticky">
            <p className="ts-toc-title">Trên trang này</p>
            <ul>
              {TOC_ITEMS.map((item) => (
                <li key={item.id}>
                  <a href={`#${item.id}`}>{item.label}</a>
                </li>
              ))}
            </ul>
            <div className="ts-toc-cta">
              <Link to="/download/tiktok" className="ts-btn ts-btn-dark">
                Mở công cụ tải <FaArrowRight size={11} />
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
