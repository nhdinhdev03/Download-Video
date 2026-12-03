import { useState } from "react";
import {
  FaArrowRight,
  FaAt,
  FaBolt,
  FaCheckCircle,
  FaDownload,
  FaEye,
  FaFacebook,
  FaInstagram,
  FaLink,
  FaPaste,
  FaShieldAlt,
  FaTiktok,
  FaTwitter,
  FaYoutube,
} from "react-icons/fa";
import { Link, useNavigate } from "react-router-dom";
import "./Home.scss";

const SHOWCASE_TABS = [
  {
    id: "tiktok",
    label: "TikTok",
    icon: FaTiktok,
    badge: "Sẵn sàng",
    title: "Tải video TikTok sắc nét, xem trước trực tiếp",
    desc: "Hỗ trợ mọi liên kết video ngắn từ tiktok.com và vm.tiktok.com. Tự động nhúng trình phát xem trước và theo dõi tiến trình tải từng phần trăm.",
    sample: "https://www.tiktok.com/@creator/video/7392018472...",
    route: "/download/tiktok",
    cta: "Mở trình tải TikTok",
    accent: "#1a0e08",
    highlights: ["Chất lượng gốc", "Xem trước trực tiếp", "Tiến trình SSE"],
    previewTitle: "Morning espresso pour · 1080p",
    previewMeta: "TikTok · MP4 · 14.2 MB",
    previewProgress: 100,
  },
  {
    id: "facebook",
    label: "Facebook",
    icon: FaFacebook,
    badge: "Sẵn sàng",
    title: "Lưu video Facebook & Reels công khai cực nhanh",
    desc: "Dán link từ facebook.com hoặc fb.watch để xem trước trực tiếp và tải tệp MP4 chất lượng cao về máy tính hoặc điện thoại.",
    sample: "https://www.facebook.com/watch?v=1029384756...",
    route: "/download/facebook",
    cta: "Mở trình tải Facebook",
    accent: "#1877f2",
    highlights: ["Video & Reels", "Hỗ trợ fb.watch", "Lưu trực tiếp MP4"],
    previewTitle: "Thiết kế giao diện tối giản · HD",
    previewMeta: "Facebook Watch · MP4 · 28.6 MB",
    previewProgress: 84,
  },
  {
    id: "instagram",
    label: "Instagram",
    icon: FaInstagram,
    badge: "Sẵn sàng",
    title: "Tải Instagram Reels gọn nhẹ chỉ trong một chạm",
    desc: "Dán đường dẫn Reel từ instagram.com, hệ thống tự làm sạch tham số theo dõi và chuẩn bị tệp video sẵn sàng để lưu về thiết bị.",
    sample: "https://www.instagram.com/reel/Cx92Kf8pLqR/",
    route: "/download/instagram",
    cta: "Mở trình tải Instagram",
    accent: "#c13584",
    highlights: ["Instagram Reels", "Tự làm sạch URL", "Tốc độ cao"],
    previewTitle: "Cinematic travel reel · 60fps",
    previewMeta: "Instagram Reel · MP4 · 9.8 MB",
    previewProgress: 92,
  },
  {
    id: "upcoming",
    label: "Sắp ra mắt",
    icon: FaYoutube,
    badge: "Đang phát triển",
    title: "Mở rộng sang YouTube, X (Twitter) và Threads",
    desc: "Cùng một giao diện tối giản, không quảng cáo làm phiền — chuẩn bị hỗ trợ thêm nhiều nền tảng video phổ biến trong các bản cập nhật tới.",
    sample: "youtube.com · x.com · threads.net",
    route: "/download/youtube",
    cta: "Xem lộ trình nền tảng",
    accent: "#c2410c",
    highlights: ["YouTube Shorts & HD", "X / Twitter Video", "Threads Media"],
    previewTitle: "Đa nền tảng hợp nhất · v2.5",
    previewMeta: "YouTube · X · Threads",
    previewProgress: 65,
  },
];

const PLATFORMS = [
  {
    name: "TikTok",
    slug: "tiktok",
    Icon: FaTiktok,
    desc: "Video ngắn, xem trước nhúng và tải tệp MP4 trực tiếp.",
    tag: "Sẵn sàng",
  },
  {
    name: "Facebook",
    slug: "facebook",
    Icon: FaFacebook,
    desc: "Video Watch, bài đăng công khai và Facebook Reels.",
    tag: "Sẵn sàng",
  },
  {
    name: "Instagram",
    slug: "instagram",
    Icon: FaInstagram,
    desc: "Reels chất lượng cao, tự làm sạch đường dẫn nhanh.",
    tag: "Sẵn sàng",
  },
];

const UPCOMING = [
  { name: "YouTube", slug: "youtube", Icon: FaYoutube },
  { name: "X (Twitter)", slug: "twitter", Icon: FaTwitter },
  { name: "Threads", slug: "threads", Icon: FaAt },
];

const FEATURES = [
  {
    icon: FaBolt,
    eyebrow: "01 · Nhận diện tức thì",
    title: "Dán một liên kết, tự chọn đúng công cụ",
    desc: "Không cần nhớ trang nào của nền tảng nào — dán link ngay tại thanh trang chủ để chuyển thẳng vào trình tải tương ứng.",
    chip: "Auto-detect URL",
  },
  {
    icon: FaEye,
    eyebrow: "02 · Xem trước rõ ràng",
    title: "Kiểm tra đúng video trước khi lưu về máy",
    desc: "Phát thử video hoặc xem ảnh thu nhỏ kèm tiêu đề ngay trên trang, tránh tải nhầm liên kết hoặc video không khả dụng.",
    chip: "Live Preview",
  },
  {
    icon: FaShieldAlt,
    eyebrow: "03 · Minh bạch & gọn nhẹ",
    title: "Tiến trình thực tế, không pop-up rác",
    desc: "Theo dõi phần trăm xử lý trực tiếp từ máy chủ qua SSE. Không yêu cầu đăng nhập tài khoản và không lưu lịch sử riêng tư.",
    chip: "Realtime SSE",
  },
];

const FAQS = [
  {
    q: "Nhdinh Downloader có miễn phí không?",
    a: "Hoàn toàn miễn phí. Bạn không cần tạo tài khoản, không giới hạn lượt tải cơ bản và không phải cài thêm tiện ích trình duyệt.",
  },
  {
    q: "Có dùng được trên điện thoại iPhone và Android không?",
    a: "Có. Toàn bộ giao diện được tối ưu cho màn hình cảm ứng với nút Dán một chạm, tương thích mượt mà trên Safari iOS và Chrome Android.",
  },
  {
    q: "Vì sao một số video không xem trước hoặc không tải được?",
    a: "Công cụ chỉ hỗ trợ các video ở chế độ công khai. Video riêng tư, giới hạn nhóm kín hoặc bài đăng đã bị xóa sẽ không thể truy xuất.",
  },
  {
    q: "Video tải về được lưu ở đâu trên thiết bị?",
    a: "Trình duyệt sẽ lưu tệp trực tiếp vào thư mục Tải xuống (Downloads) mặc định của máy tính hoặc ứng dụng Tệp (Files) trên điện thoại.",
  },
];

function detectPlatformRoute(raw) {
  try {
    const parsed = new URL(raw.trim());
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    const host = parsed.hostname.toLowerCase();
    const encoded = encodeURIComponent(parsed.href);
    if (host.includes("tiktok.com")) {
      return `/download/tiktok?url=${encoded}`;
    }
    if (host.includes("facebook.com") || host.includes("fb.watch") || host.includes("fb.com")) {
      return `/download/facebook?url=${encoded}&action=preview`;
    }
    if (host.includes("instagram.com")) {
      return `/download/instagram?url=${encoded}`;
    }
    return null;
  } catch {
    return null;
  }
}

export default function Home() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("tiktok");
  const [quickUrl, setQuickUrl] = useState("");
  const [quickHint, setQuickHint] = useState("");

  const currentTab =
    SHOWCASE_TABS.find((t) => t.id === activeTab) || SHOWCASE_TABS[0];
  const ActiveIcon = currentTab.icon;

  function handleQuickSubmit(e) {
    e.preventDefault();
    const trimmed = quickUrl.trim();
    if (!trimmed) {
      setQuickHint("Hãy dán liên kết TikTok, Facebook hoặc Instagram.");
      return;
    }
    const target = detectPlatformRoute(trimmed);
    if (!target) {
      setQuickHint(
        "Chưa nhận diện được nền tảng. Hiện hỗ trợ tiktok.com, facebook.com, fb.watch và instagram.com."
      );
      return;
    }
    setQuickHint("");
    navigate(target);
  }

  async function handleQuickPaste() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setQuickHint("Bộ nhớ tạm đang trống.");
        return;
      }
      setQuickUrl(text);
      const target = detectPlatformRoute(text);
      if (target) {
        setQuickHint("");
        navigate(target);
      } else {
        setQuickHint("Đã dán liên kết — hãy kiểm tra đúng link TikTok, Facebook hoặc Instagram.");
      }
    } catch {
      setQuickHint("Hãy dán trực tiếp liên kết vào ô nhập phía trên.");
    }
  }

  return (
    <div className="ts-home">
      {/* Espresso-to-Burnt-Orange Hero */}
      <section className="ts-hero" aria-labelledby="ts-hero-title">
        <div className="ts-hero-sun" aria-hidden="true" />
        <div className="ts-wrap ts-hero-inner">
          <div className="ts-hero-copy ts-fade-up">
            <Link to="/guide" className="ts-hero-pill">
              <span className="ts-hero-pill-dot" aria-hidden="true" />
              <span>
                <b>Nhanh · Miễn phí</b> · Không cần đăng nhập
              </span>
              <FaArrowRight size={11} aria-hidden="true" />
            </Link>

            <h1 id="ts-hero-title">
              Tải video về máy,
              <br />
              mượt mà trong vài giây
            </h1>

            <p className="ts-hero-sub">
              Dán liên kết TikTok, Facebook hoặc Instagram Reels — tự động nhận
              diện nền tảng, xem trước trực tiếp và lưu tệp chất lượng cao.
            </p>

            <div className="ts-hero-actions">
              <form
                className="ts-quick-bar"
                onSubmit={handleQuickSubmit}
                noValidate
              >
                <span className="ts-quick-prefix" aria-hidden="true">
                  <FaLink size={13} />
                </span>
                <label htmlFor="ts-quick-url" className="ts-sr-only">
                  Dán liên kết video
                </label>
                <input
                  id="ts-quick-url"
                  type="url"
                  value={quickUrl}
                  onChange={(e) => {
                    setQuickUrl(e.target.value);
                    if (quickHint) setQuickHint("");
                  }}
                  placeholder="Dán link TikTok, Facebook, Instagram..."
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="ts-quick-paste"
                  onClick={handleQuickPaste}
                  title="Dán từ bộ nhớ tạm"
                  aria-label="Dán liên kết từ bộ nhớ tạm"
                >
                  <FaPaste size={13} />
                </button>
                <button type="submit" className="ts-quick-go">
                  Tải
                  <FaArrowRight size={11} aria-hidden="true" />
                </button>
              </form>

              <Link to="/guide" className="ts-btn ts-btn-lg ts-btn-light">
                Xem hướng dẫn
                <FaArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>

            {quickHint && (
              <p className="ts-quick-hint" role="alert">
                {quickHint}
              </p>
            )}
          </div>

          {/* Frosted Glass Tab Showcase */}
          <div className="ts-work">
            <div
              className="ts-tabs ts-work-tabs"
              role="tablist"
              aria-label="Xem trước các nền tảng"
            >
              {SHOWCASE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={activeTab === tab.id}
                  aria-controls={`panel-${tab.id}`}
                  className="ts-tab"
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="ts-work-frame">
              <div
                id={`panel-${currentTab.id}`}
                role="tabpanel"
                aria-labelledby={`tab-${currentTab.id}`}
                className="ts-work-stage"
                data-tab={currentTab.id}
              >
                <div className="ts-stage-info">
                  <div className="ts-stage-head">
                    <span
                      className="ts-stage-icon"
                      style={{ background: currentTab.accent }}
                    >
                      <ActiveIcon />
                    </span>
                    <span
                      className={
                        "ts-chip " +
                        (currentTab.id === "upcoming"
                          ? "ts-chip-accent"
                          : "ts-chip-success")
                      }
                    >
                      {currentTab.badge}
                    </span>
                  </div>

                  <h2>{currentTab.title}</h2>
                  <p>{currentTab.desc}</p>

                  <div className="ts-stage-sample">
                    <code>{currentTab.sample}</code>
                  </div>

                  <div className="ts-stage-tags">
                    {currentTab.highlights.map((item) => (
                      <span key={item} className="ts-chip">
                        <FaCheckCircle size={10} aria-hidden="true" />
                        {item}
                      </span>
                    ))}
                  </div>

                  <div className="ts-stage-cta">
                    <Link to={currentTab.route} className="ts-btn ts-btn-dark">
                      {currentTab.cta}
                      <FaArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                <div className="ts-stage-visual" aria-hidden="true">
                  <div className="ts-mock-card">
                    <div className="ts-mock-top">
                      <span className="ts-mock-dots">
                        <i />
                        <i />
                        <i />
                      </span>
                      <span className="ts-mock-pill">{currentTab.label}</span>
                    </div>
                    <div className="ts-mock-screen">
                      <div className="ts-mock-play">
                        <FaDownload />
                      </div>
                      <div className="ts-mock-caption">
                        <strong>{currentTab.previewTitle}</strong>
                        <span>{currentTab.previewMeta}</span>
                      </div>
                    </div>
                    <div className="ts-mock-meter">
                      <div className="ts-mock-meter-head">
                        <span>Trạng thái máy chủ</span>
                        <strong>{currentTab.previewProgress}%</strong>
                      </div>
                      <div className="ts-mock-bar">
                        <span
                          style={{ width: `${currentTab.previewProgress}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: Supported Platforms Board */}
      <section
        className="ts-section"
        id="vd-tools"
        aria-labelledby="ts-platforms-title"
      >
        <div className="ts-wrap">
          <div className="ts-section-head">
            <p className="ts-eyebrow">Nền tảng</p>
            <h2 id="ts-platforms-title" className="ts-h2">
              Chọn nơi bạn muốn tải video.
            </h2>
            <p className="ts-lede">
              Mỗi trình tải được tinh chỉnh riêng cho cấu trúc liên kết và luồng
              phát của từng mạng xã hội.
            </p>
          </div>

          <div className="ts-cells">
            {PLATFORMS.map(({ name, slug, Icon, desc, tag }) => (
              <Link
                key={slug}
                to={`/download/${slug}`}
                className={`ts-cell ts-cell-${slug}`}
              >
                <div className="ts-cell-top">
                  <span className="ts-cell-icon">
                    <Icon />
                  </span>
                  <span className="ts-chip ts-chip-success">{tag}</span>
                </div>
                <h3>{name}</h3>
                <p>{desc}</p>
                <span className="ts-cell-more">
                  Mở công cụ <FaArrowRight size={11} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>

          <div className="ts-upcoming-strip">
            <span className="ts-upcoming-label">Sắp hỗ trợ</span>
            <div className="ts-upcoming-links">
              {UPCOMING.map(({ name, slug, Icon }) => (
                <Link
                  key={slug}
                  to={`/download/${slug}`}
                  className={`ts-upcoming-pill ts-up-${slug}`}
                >
                  <Icon size={13} aria-hidden="true" />
                  <span>{name}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Editorial Feature Cards */}
      <section className="ts-section" aria-labelledby="ts-features-title">
        <div className="ts-wrap">
          <div className="ts-section-head">
            <p className="ts-eyebrow">Trải nghiệm</p>
            <h2 id="ts-features-title" className="ts-h2">
              Thiết kế gọn nhẹ, không quảng cáo làm phiền.
            </h2>
            <p className="ts-lede">
              Tập trung tuyệt đối vào tốc độ thao tác từ lúc sao chép liên kết
              tới khi tệp video nằm gọn trong máy bạn.
            </p>
          </div>

          <div className="ts-feature-grid">
            {FEATURES.map(({ icon: Icon, eyebrow, title, desc, chip }, idx) => (
              <article
                key={eyebrow}
                className={`ts-surface ts-feature-card ts-feat-${idx + 1}`}
              >
                <div className="ts-feature-art" aria-hidden="true">
                  <span className="ts-feature-badge">
                    <Icon />
                  </span>
                  <span className="ts-feature-chip">{chip}</span>
                </div>
                <div className="ts-feature-body">
                  <span className="ts-feature-step">{eyebrow}</span>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: FAQ */}
      <section className="ts-section" aria-labelledby="ts-faq-title">
        <div className="ts-wrap">
          <div className="ts-section-head">
            <p className="ts-eyebrow">Hỏi đáp</p>
            <h2 id="ts-faq-title" className="ts-h2">
              Câu hỏi thường gặp
            </h2>
          </div>

          <div className="ts-faq-grid">
            {FAQS.map(({ q, a }) => (
              <article key={q} className="ts-surface ts-faq-card">
                <h3>{q}</h3>
                <p>{a}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
