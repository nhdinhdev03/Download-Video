import { FaCut, FaFacebook, FaInstagram, FaTiktok } from "react-icons/fa";

export const PLATFORMS_LIST = [
  {
    id: "tiktok",
    name: "TikTok",
    route: "/download/tiktok",
    Icon: FaTiktok,
    channelCode: "CH-01",
    specTag: "4K · 120FPS · MP4/MP3",
    accentHex: "#141311",
    badge: "Sẵn sàng",
    title: "Tải video TikTok",
    subtitle:
      "Dán liên kết từ tiktok.com, vt.tiktok.com hoặc vm.tiktok.com để xem trước, chọn chất lượng gốc tới 4K/120fps và tải tệp MP4/MP3.",
    placeholder:
      "https://www.tiktok.com/@.../video/... hoặc https://vt.tiktok.com/...",
    tip: "Nhấn Chia sẻ → Sao chép liên kết trên ứng dụng TikTok rồi bấm Dán (tự lọc link ngay cả khi kèm chữ).",
    rule: "tiktok.com · vt.tiktok.com · vm.tiktok.com",
    shortDesc:
      "Video ngắn từ tiktok.com, vt.tiktok.com, vm.tiktok.com với tùy chọn HD, 4K và MP3.",
    sampleUrl: "https://www.tiktok.com/@creator/video/7392018472910293",
    showcase: {
      title: "Tải video TikTok sắc nét, xem trước trực tiếp",
      desc: "Hỗ trợ mọi liên kết video ngắn từ tiktok.com, vt.tiktok.com và vm.tiktok.com. Tự động hiển thị bản xem trước và theo dõi tiến trình tải từng phần trăm.",
      sample: "https://www.tiktok.com/@creator/video/7392018472...",
      cta: "Mở trình tải TikTok",
      accent: "#1a0e08",
      highlights: ["Chất lượng gốc 4K", "Xem trước trực tiếp", "Tiến trình SSE"],
      previewTitle: "Morning espresso pour · 1080p",
      previewMeta: "TikTok · MP4 · 14.2 MB",
      previewProgress: 100,
    },
  },
  {
    id: "facebook",
    name: "Facebook",
    route: "/download/facebook",
    Icon: FaFacebook,
    channelCode: "CH-02",
    specTag: "H.264 · HD · REELS",
    accentHex: "#1858d6",
    badge: "Sẵn sàng",
    title: "Tải video Facebook",
    subtitle:
      "Hỗ trợ Facebook Watch, Reels, bài đăng video công khai và link rút gọn fb.watch / share/v với tự động tối ưu H.264 phát mượt mọi thiết bị.",
    placeholder:
      "https://www.facebook.com/watch?v=... hoặc https://fb.watch/...",
    tip: "Chỉ hỗ trợ video công khai. Nhấn Chia sẻ → Sao chép liên kết trên Facebook rồi bấm Dán.",
    rule: "facebook.com/watch · /share/v/ · fb.watch",
    shortDesc:
      "Video Watch, Reels, bài đăng công khai và link rút gọn fb.watch / share/v.",
    sampleUrl: "https://www.facebook.com/share/v/1FERcpgDrc/",
    showcase: {
      title: "Lưu video Facebook & Reels công khai cực nhanh",
      desc: "Dán link từ facebook.com, /share/v/ hoặc fb.watch để xem trước trực tiếp và tải tệp MP4 H.264 tương thích mọi thiết bị.",
      sample: "https://www.facebook.com/watch?v=1029384756...",
      cta: "Mở trình tải Facebook",
      accent: "#1877f2",
      highlights: ["Video & Reels", "Tự tối ưu H.264", "Lưu trực tiếp MP4"],
      previewTitle: "Thiết kế giao diện tối giản · HD",
      previewMeta: "Facebook Watch · MP4 · 28.6 MB",
      previewProgress: 84,
    },
  },
  {
    id: "instagram",
    name: "Instagram",
    route: "/download/instagram",
    Icon: FaInstagram,
    channelCode: "CH-03",
    specTag: "REELS · 60FPS · MP3",
    accentHex: "#c8234b",
    badge: "Sẵn sàng",
    title: "Tải video Instagram",
    subtitle:
      "Hỗ trợ Instagram Reels, bài đăng video (/p/, /reel/, /reels/) và link rút gọn instagr.am chất lượng cao.",
    placeholder: "https://www.instagram.com/reel/... hoặc /p/...",
    tip: "Hỗ trợ video và Reels công khai từ instagram.com hoặc instagr.am.",
    rule: "instagram.com/reel/ · /p/ · instagr.am",
    shortDesc:
      "Reels, bài đăng video (/p/, /reel/) và instagr.am chất lượng cao.",
    sampleUrl: "https://www.instagram.com/reel/Cx92Kf8pLqR/",
    showcase: {
      title: "Tải Instagram Reels & bài đăng video gọn nhẹ",
      desc: "Hỗ trợ liên kết /reel/, /reels/, /p/ và instagr.am — chọn độ phân giải HD hoặc tách âm thanh MP3 mượt mà.",
      sample: "https://www.instagram.com/reel/Cx92Kf8pLqR/",
      cta: "Mở trình tải Instagram",
      accent: "#c13584",
      highlights: ["Reels & Video", "HD & MP3", "Tốc độ cao"],
      previewTitle: "Cinematic travel reel · 60fps",
      previewMeta: "Instagram Reel · MP4 · 9.8 MB",
      previewProgress: 92,
    },
  },
  {
    id: "capcut",
    name: "CapCut",
    route: "/download/capcut",
    Icon: FaCut,
    channelCode: "CH-04",
    specTag: "DELOGO · H.264 · HD",
    accentHex: "#0d8a5f",
    badge: "Không logo",
    title: "Tải video CapCut không logo",
    subtitle:
      "Dán liên kết mẫu CapCut (capcut.com/tv2/, /t/ hoặc /template-detail/) để tự động nhận diện, xóa logo/ID và tải video chuẩn H.264.",
    placeholder: "https://www.capcut.com/tv2/... hoặc /template-detail/...",
    tip: "Mở mẫu CapCut → nhấn Chia sẻ → Sao chép liên kết rồi dán vào đây. Video tự động xóa logo góc và tối ưu chuẩn H.264.",
    rule: "capcut.com/tv2/ · /template-detail/",
    shortDesc:
      "Video mẫu CapCut sạch không logo/watermark từ link /tv2/ và /template-detail/.",
    sampleUrl: "https://www.capcut.com/tv2/ZSsgNg1gc/",
    showcase: {
      title: "Tải video mẫu CapCut sạch, không dính watermark",
      desc: "Dán link mẫu từ capcut.com/tv2/ hoặc /template-detail/ để tự động xóa logo CapCut, giữ FPS gốc và chuyển mã H.264 mượt mọi thiết bị.",
      sample: "https://www.capcut.com/tv2/ZSsgNg1gc/",
      cta: "Mở trình tải CapCut",
      accent: "#0d9488",
      highlights: ["Không logo / Watermark", "H.264 mượt mọi máy", "Tách MP3"],
      previewTitle: "Trend 4k QUALITI · Không logo",
      previewMeta: "CapCut Template · MP4 · H.264",
      previewProgress: 100,
    },
  },
];

export const PLATFORM_MAP = Object.fromEntries(
  PLATFORMS_LIST.map((item) => [item.id, item])
);
