import { useRef, useState } from "react";
import {
  FaArrowRight,
  FaBolt,
  FaCheckCircle,
  FaDownload,
  FaEye,
  FaLink,
  FaPaste,
  FaShieldAlt,
  FaTimes,
} from "react-icons/fa";
import { Link, useNavigate } from "react-router-dom";
import { PLATFORMS_LIST } from "../../config/platforms";
import {
  detectPlatform,
  extractUrl,
  PLATFORM_LABELS,
} from "../../utils/validateUrl";
import "./Home.scss";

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
    desc: "Xem trước ảnh thu nhỏ, tiêu đề, độ phân giải và FPS ngay trên trang để tránh tải nhầm liên kết.",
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
  const href = extractUrl(raw);
  if (!href) return null;
  const platform = detectPlatform(href);
  if (!platform) return null;
  return `/download/${platform}?url=${encodeURIComponent(href)}`;
}

export default function Home() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("tiktok");
  const [quickUrl, setQuickUrl] = useState("");
  const [quickHint, setQuickHint] = useState("");
  const tabRefs = useRef([]);

  const currentTab =
    PLATFORMS_LIST.find((t) => t.id === activeTab) || PLATFORMS_LIST[0];
  const ActiveIcon = currentTab.Icon;
  const detectedPlatform = detectPlatform(quickUrl);

  function handleQuickSubmit(e) {
    e.preventDefault();
    const trimmed = quickUrl.trim();
    if (!trimmed) {
      setQuickHint(
        "Hãy dán liên kết TikTok, Facebook, Instagram hoặc CapCut."
      );
      return;
    }
    const target = detectPlatformRoute(trimmed);
    if (!target) {
      setQuickHint(
        "Chưa nhận diện được nền tảng. Hiện hỗ trợ TikTok, Facebook, Instagram và CapCut."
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
        setQuickHint(
          "Đã dán liên kết — hãy kiểm tra đúng link TikTok, Facebook, Instagram hoặc CapCut."
        );
      }
    } catch {
      setQuickHint("Hãy dán trực tiếp liên kết vào ô nhập phía trên.");
    }
  }

  function handleTabKeyDown(e, index) {
    const count = PLATFORMS_LIST.length;
    let nextIndex = -1;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % count;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + count) % count;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = count - 1;
    }
    if (nextIndex >= 0) {
      e.preventDefault();
      setActiveTab(PLATFORMS_LIST[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  return (
    <div className="ts-home">
      {/* Dynamic Multi-Tone Hero */}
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
              Dán liên kết TikTok, Facebook, Instagram hoặc CapCut không logo —
              tự động nhận diện nền tảng, xem trước trực tiếp và lưu tệp chất
              lượng cao.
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
                  placeholder="Dán link TikTok, Facebook, Instagram, CapCut..."
                  autoComplete="off"
                  spellCheck={false}
                />
                {quickUrl && (
                  <button
                    type="button"
                    className="ts-quick-clear"
                    onClick={() => {
                      setQuickUrl("");
                      setQuickHint("");
                    }}
                    title="Xóa liên kết"
                    aria-label="Xóa liên kết"
                  >
                    <FaTimes size={12} />
                  </button>
                )}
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

            {detectedPlatform && !quickHint && (
              <p className="ts-quick-detected" role="status" aria-live="polite">
                <FaCheckCircle size={12} aria-hidden="true" />
                <span>
                  Đã nhận diện:{" "}
                  <strong>
                    {PLATFORM_LABELS[detectedPlatform]}
                    {detectedPlatform === "capcut" ? " (Không logo)" : ""}
                  </strong>{" "}
                  — nhấn <b>Tải</b> để mở ngay
                </span>
              </p>
            )}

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
              {PLATFORMS_LIST.map((tab, idx) => (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={activeTab === tab.id}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  className="ts-tab"
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  {tab.name}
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
                      style={{ background: currentTab.showcase.accent }}
                    >
                      <ActiveIcon />
                    </span>
                    <span className="ts-chip ts-chip-success">
                      {currentTab.badge}
                    </span>
                  </div>

                  <h2>{currentTab.showcase.title}</h2>
                  <p>{currentTab.showcase.desc}</p>

                  <div className="ts-stage-sample">
                    <code>{currentTab.showcase.sample}</code>
                  </div>

                  <div className="ts-stage-tags">
                    {currentTab.showcase.highlights.map((item) => (
                      <span key={item} className="ts-chip">
                        <FaCheckCircle size={10} aria-hidden="true" />
                        {item}
                      </span>
                    ))}
                  </div>

                  <div className="ts-stage-cta">
                    <Link to={currentTab.route} className="ts-btn ts-btn-dark">
                      {currentTab.showcase.cta}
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
                      <span className="ts-mock-pill">{currentTab.name}</span>
                    </div>
                    <div className="ts-mock-screen">
                      <div className="ts-mock-play">
                        <FaDownload />
                      </div>
                      <div className="ts-mock-caption">
                        <strong>{currentTab.showcase.previewTitle}</strong>
                        <span>{currentTab.showcase.previewMeta}</span>
                      </div>
                    </div>
                    <div className="ts-mock-meter">
                      <div className="ts-mock-meter-head">
                        <span>Trạng thái máy chủ</span>
                        <strong>{currentTab.showcase.previewProgress}%</strong>
                      </div>
                      <div className="ts-mock-bar">
                        <span
                          style={{
                            width: `${currentTab.showcase.previewProgress}%`,
                          }}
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
            {PLATFORMS_LIST.map(({ id, name, route, Icon, shortDesc, badge }) => (
              <Link key={id} to={route} className={`ts-cell ts-cell-${id}`}>
                <div className="ts-cell-top">
                  <span className="ts-cell-icon">
                    <Icon />
                  </span>
                  <span className="ts-chip ts-chip-success">{badge}</span>
                </div>
                <h3>{name}</h3>
                <p>{shortDesc}</p>
                <span className="ts-cell-more">
                  Mở công cụ <FaArrowRight size={11} aria-hidden="true" />
                </span>
              </Link>
            ))}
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
