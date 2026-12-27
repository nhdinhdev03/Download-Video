# Social Video Downloader (Nhdinh Downloader)

![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.5.3-6DB33F?style=flat-square&logo=springboot&logoColor=white)
![Java](https://img.shields.io/badge/Java-17-ED8B00?style=flat-square&logo=openjdk&logoColor=white)
![React](https://img.shields.io/badge/React-18.3.1-61DAFB?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5.4.20-646CFF?style=flat-square&logo=vite&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Ready-5A0FC8?style=flat-square&logo=pwa&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Multi--Stage-2496ED?style=flat-square&logo=docker&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-2.1.9-6E9F18?style=flat-square&logo=vitest&logoColor=white)

**Social Video Downloader** (tên hiển thị trên ứng dụng: **Nhdinh Downloader**) là ứng dụng full-stack hỗ trợ xem trước và tải video/âm thanh từ **5 nền tảng mạng xã hội**: **YouTube**, **TikTok**, **Facebook**, **Instagram** và **CapCut** (hỗ trợ phát hiện/làm sạch watermark template). Ứng dụng kết hợp **React + Vite PWA** (giao diện dark cyan hiện đại) ở frontend với **Spring Boot 3.5.3 + `yt-dlp` + `ffmpeg`** ở backend, theo dõi tiến trình tải thời gian thực qua **Server-Sent Events (SSE)** và đi kèm **Trợ lý AI hỗ trợ sự cố**.

---

## Live Demo

- **Frontend Deployment**: [https://download-video-teal.vercel.app](https://download-video-teal.vercel.app)

> [!NOTE]
> Frontend được cấu hình sẵn cho cả **Vercel** (`vercel.json`) và **Netlify** (`netlify.toml`). Chức năng xem trước/tải video yêu cầu backend Spring Boot kèm `yt-dlp` và `ffmpeg` đang chạy và được trỏ tới qua biến môi trường `VITE_API_BASE` (hoặc reverse proxy `/api`).

---

## Mục lục

- [Tính năng nổi bật](#tính-năng-nổi-bật)
- [Kiến trúc hệ thống](#kiến-trúc-hệ-thống)
- [Tech Stack](#tech-stack)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Yêu cầu hệ thống & Cài đặt nhanh](#yêu-cầu-hệ-thống--cài-đặt-nhanh)
- [Biến môi trường](#biến-môi-trường)
- [Tổng quan API](#tổng-quan-api)
- [Testing & Scripts](#testing--scripts)
- [Ghi chú & Giới hạn đã biết](#ghi-chú--giới-hạn-đã-biết)
- [Tác giả](#tác-giả)

---

## Tính năng nổi bật

### 1. Hỗ trợ 5 nền tảng (`Platform` enum)
- **YouTube** (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `music.youtube.com`, `youtu.be`) — có controller riêng (`/api/youtube/*`), kiểm tra URL video cụ thể (`/watch?v=`, `/shorts/`, `/embed/`, `/live/`, `youtu.be/<id>`), hỗ trợ chế độ codec tương thích (`compatible`) hoặc gốc (`original`).
- **TikTok** (`tiktok.com`, gồm cả link rút gọn như `vt.tiktok.com`)
- **Facebook** (`facebook.com`, `fb.watch`, `fb.com`)
- **Instagram** (`instagram.com`, `instagr.am`)
- **CapCut** (`capcut.com`) — xử lý riêng qua `CapCutService` (đọc metadata SSR `__MODERN_ROUTER_DATA__` / `__MODERN_SSR_DATA__`) và `CapCutWatermarkCleaner` (phát hiện watermark góc cố định/nhảy vị trí và tạo filter `ffmpeg delogo` theo khung thời gian).
- Tự động bóc tách URL hợp lệ từ đoạn văn bản chia sẻ kèm caption (`VideoController.cleanUrl`) và hỗ trợ chế độ tự nhận diện nền tảng (`/api/auto/*`).

### 2. Lựa chọn chất lượng & Theo dõi tiến trình SSE
- Các mức chất lượng được hỗ trợ (`Quality` enum): `best`, `8k` (`4320p`), `4k` (`2160p`), `2k` (`1440p`), `1080p`, `720p`, `480p`, `360p`, `240p`, `144p`, và `audio` / `mp3`.
- Backend không quảng cáo độ phân giải cao hơn chất lượng gốc của nguồn (với video dọc, phân loại theo cạnh ngắn).
- Tiến trình tải gửi thời gian thực qua **SSE** (`stage`, `progress` kèm tốc độ/ETA, heartbeat `ping` mỗi 12 giây, `done` kèm `downloadUrl`, hoặc `error` kèm mã lỗi cấu trúc).
- Tạo header `Content-Disposition` chuẩn RFC 6266 (ASCII fallback + `filename*=UTF-8''...`) để tải file có tên tiếng Việt/CJK/emoji ổn định trên iOS Safari, Android Chrome và WebView.

### 3. Proxy Thumbnail an toàn & Bảo mật SSRF
- Endpoint `GET /api/thumbnail?url=...` proxy ảnh xem trước từ CDN của các nền tảng (tránh lỗi chặn cross-site trên Instagram/Facebook).
- `UrlSafety` kiểm tra HTTPS công khai, danh sách host cho phép (`THUMB_HOSTS`), chặn địa chỉ nội bộ/localhost, kiểm soát redirect và giới hạn dung lượng `8 MB`.

### 4. Trợ lý AI hỗ trợ sự cố (`AiAssistantController`, `AiAssistantService`)
- Hỗ trợ 2 chế độ: **AI mode** (qua `AiProviderClient` — hỗ trợ **Gemini REST API** mặc định `gemini-2.5-flash` hoặc **OpenAI-compatible Chat Completions**) và **Guide-only mode** (khi chưa cấu hình API key, dùng tri thức lỗi xác định sẵn trong `AiSupportKnowledge`).
- Làm sạch dữ liệu đầu vào trước khi gửi AI (loại bỏ URL, cookie, Bearer/API token, email, stack trace, thẻ HTML), giới hạn tốc độ theo IP và giới hạn lịch sử hội thoại.
- Hỗ trợ trả lời thường (`POST /api/assistant/ask`) và streaming từng cụm từ qua SSE (`POST /api/assistant/stream`).
- Đề xuất thao tác tương tác trên giao diện (`START_GUIDED_TOUR`, `OPEN_DEVELOPER_XRAY`, `REDUCE_ANIMATIONS`).

### 5. Frontend PWA, Đa ngôn ngữ & Tính năng trải nghiệm
- **Progressive Web App (PWA)** qua `vite-plugin-pwa` (Workbox cache, `autoUpdate`, `manifest.json` nền tối `#050505` / `theme_color: #111111`).
- **8 ngôn ngữ**: Tiếng Việt (`vi`, mặc định), English (`en`), 简体中文 (`zh`), 日本語 (`ja`), 한국어 (`ko`), ไทย (`th`), Bahasa Indonesia (`id`), Español (`es`) — có bài test parity giữa các bộ dịch (`i18nParity.test.js`).
- **Lịch sử tải gần đây** (`useRecentDownloads`, `recentHistory.js`), **Guided Tour** (`features/guided-tour`), **Developer X-Ray** (`features/developer-xray`), **Performance mode** (`features/performance`), và trang hướng dẫn **Guide** (`/guide`).

---

## Kiến trúc hệ thống

```mermaid
flowchart LR
    U["Người dùng / Trình duyệt"] --> FE["Frontend (React 18 + Vite PWA)"]
    FE -->|"POST /api/{platform}/preview"| BE["Backend (Spring Boot 3.5.3 :8081)"]
    FE -->|"GET /api/{platform}/download/stream (SSE)"| BE
    FE -->|"GET /api/files/{id}"| BE
    FE -->|"GET /api/thumbnail?url=..."| BE
    FE -->|"POST /api/assistant/stream (SSE)"| BE

    subgraph BackendServices["Download Video Backend"]
        BE --> YT["YtDlpService (yt-dlp + ffmpeg)"]
        BE --> CC["CapCutService + CapCutWatermarkCleaner"]
        BE --> JOB["DownloadJobService (Queue + TTL Cleanup)"]
        BE --> AI["AiAssistantService + AiProviderClient"]
        BE --> SAFE["UrlSafety (Thumbnail SSRF Guard)"]
    end

    YT --> Platforms["YouTube / TikTok / Facebook / Instagram"]
    CC --> CapCutCDN["CapCut SSR & CDN"]
    SAFE --> ThumbCDN["Platform Image CDNs"]
    AI -->|"Tùy chọn (nếu có API key)"| LLM["Gemini / OpenAI-compatible API"]
    JOB --> Temp["Temp WorkDir (TTL mặc định 30 phút)"]
```

---

## Tech Stack

### Backend (`Download-Video-Nhdinh/download-video-be`)

| Thành phần | Công nghệ / Thư viện | Phiên bản (`pom.xml` / `Dockerfile`) |
| --- | --- | --- |
| Framework | Spring Boot (`web`, `actuator`, `test`) | `3.5.3` |
| Ngôn ngữ / Runtime | Java (Eclipse Temurin) | `17` |
| Build Tool | Apache Maven / Maven Wrapper | `3.9` (wrapper `3.3.2`, Maven `3.9.10`) |
| Video Extractor | `yt-dlp` | Cài qua `pip` trong `/opt/yt-dlp` (Docker) |
| Media Processor | `ffmpeg` | `apt-get` (`eclipse-temurin:17-jre-jammy`) |
| Containerization | Docker multi-stage build | `maven:3.9-eclipse-temurin-17` → `eclipse-temurin:17-jre-jammy` |

### Frontend (`Download-Video-Nhdinh/download-video-fe`)

| Thành phần | Công nghệ / Thư viện | Phiên bản (`package.json`) |
| --- | --- | --- |
| UI Framework | React / React DOM | `^18.3.1` |
| Routing | `react-router-dom` | `^7.6.3` |
| Build Tool | Vite + `@vitejs/plugin-react-swc` | `^5.4.20` / `^3.11.0` |
| PWA | `vite-plugin-pwa` (Workbox) | `^0.20.5` |
| Icons | `react-icons` | `^5.5.0` |
| Styling | Sass (`sass`), PostCSS, Autoprefixer | `^1.93.2` / `^8.5.6` / `^10.4.21` |
| Testing | Vitest, `@vitest/ui`, `jsdom`, Testing Library | `^2.1.9` / `^25.0.1` / `@testing-library/react ^16.3.0` |
| Deployment Config | Vercel (`vercel.json`), Netlify (`netlify.toml`) | Vite SPA + caching/security headers |

---

## Cấu trúc thư mục

```text
social-video-downloader/
└── Download-Video-Nhdinh/
    ├── download-video-be/
    │   ├── .mvn/wrapper/                  # Cấu hình Maven Wrapper (3.9.10)
    │   ├── src/
    │   │   ├── main/java/video/example/com/
    │   │   │   ├── config/                # AiAssistantProperties, DownloaderProperties, WebConfig
    │   │   │   ├── controller/            # VideoController, YouTubeController, SystemController,
    │   │   │   │                          # AiAssistantController, ApiExceptionHandler, ControllerSupport
    │   │   │   ├── model/                 # Platform, Quality, VideoInfo, ErrorCode, ApiException
    │   │   │   ├── service/               # YtDlpService, CapCutService, CapCutWatermarkCleaner, DownloadJobService,
    │   │   │   │                          # AiAssistantService, AiProviderClient, AiSupportKnowledge,
    │   │   │   │                          # ErrorTranslator, ProgressTracker, SlidingWindowLimiter,
    │   │   │   │                          # UrlSafety, DownloadListener
    │   │   │   └── Application.java
    │   │   ├── main/resources/
    │   │   │   └── application.properties # Cấu hình mặc định cổng 8081 & biến môi trường
    │   │   └── test/java/video/example/com/
    │   │       └── ApplicationTests.java  # Bộ kiểm thử unit/context Spring Boot
    │   ├── Dockerfile                     # Multi-stage build kèm ffmpeg, python3 và yt-dlp
    │   ├── mvnw / mvnw.cmd
    │   └── pom.xml
    └── download-video-fe/
        ├── public/                        # favicon, logos, manifest.json, _redirects, robots.txt, sitemap.xml
        ├── src/
        │   ├── components/                # AiAssistant, CopyrightNotice, CoverStage, DownloaderShell,
        │   │                              # ErrorBoundary, FloatingSupportDock, Footer, Header, RecentDownloads, Shared
        │   ├── config/                    # contact.js, navigation.js, platforms.js
        │   ├── features/                  # ai-assistant, developer-xray, guided-tour, performance
        │   ├── hooks/                     # useDownloader, useRecentDownloads, useServerHealth, useClipboardCopy, ...
        │   ├── i18n/                      # I18nContext, languages.js, translations/ (8 ngôn ngữ), i18nParity.test.js
        │   ├── layouts/                   # MainLayout.jsx / .scss
        │   ├── pages/                     # Home, Guide, NotFound
        │   ├── shared/                    # Shared components & services
        │   ├── styles/                    # uupm.scss
        │   ├── utils/                     # api.js, formatOptions.js, keyboard.js, recentHistory.js, validateUrl.js
        │   ├── App.jsx                    # Khai báo routes lazy-loaded
        │   └── index.jsx                  # Entrypoint React
        ├── index.html
        ├── netlify.toml
        ├── package.json
        ├── postcss.config.js
        ├── vercel.json
        └── vite.config.js                 # Cấu hình SWC, PWA, path aliases, port 3000 & Vitest
```

---

## Yêu cầu hệ thống & Cài đặt nhanh

### Yêu cầu
- **Backend**: Java `17`, Maven (hoặc dùng `./mvnw`), **`yt-dlp`**, và **`ffmpeg`** có sẵn trong `PATH` — *hoặc* chỉ cần **Docker**.
- **Frontend**: Node.js `>= 18` (khớp `NODE_VERSION = "18"` trong `netlify.toml`) và `npm`.

### 1. Clone repository

```bash
git clone https://github.com/nhdinhdev03/social-video-downloader.git
cd social-video-downloader
```

### 2. Chạy Backend (cổng `8081`)

**Cách A — Chạy trực tiếp bằng Maven Wrapper** (yêu cầu đã cài `yt-dlp` và `ffmpeg`):

```bash
cd Download-Video-Nhdinh/download-video-be
./mvnw spring-boot:run
```

> Trên Windows dùng `mvnw.cmd spring-boot:run`.

**Cách B — Chạy bằng Docker** (đã cài sẵn `ffmpeg`, `python3` và `yt-dlp`):

```bash
cd Download-Video-Nhdinh/download-video-be
docker build -t social-video-downloader-be .
docker run -p 8081:8081 \
  -e APP_CORS_ALLOWED_ORIGINS="http://localhost:3000" \
  -e AI_API_KEY="<YOUR_AI_API_KEY>" \
  social-video-downloader-be
```

Kiểm tra backend hoạt động tại: `http://localhost:8081/api/health`.

### 3. Chạy Frontend (cổng `3000`)

```bash
cd Download-Video-Nhdinh/download-video-fe
npm install
npm run dev
```

Khi chạy ở `localhost`, `src/utils/api.js` tự động gọi backend tại `http://localhost:8081/api` (nếu không đặt `VITE_API_BASE`).

---

## Biến môi trường

> [!CAUTION]
> **Không bao giờ commit khóa API hoặc file `.env` chứa secret lên repository.** Hãy luôn sử dụng placeholder khi cấu hình mẫu và đặt giá trị thật qua biến môi trường trên máy chủ triển khai.

### Backend (`application.properties`)

| Biến môi trường | Thuộc tính Spring | Giá trị mẫu / Mặc định | Mô tả |
| --- | --- | --- | --- |
| `APP_CORS_ALLOWED_ORIGINS` | `app.cors.allowed-origins` | `<YOUR_FRONTEND_ORIGIN>` (mặc định `*`) | Danh sách origin CORS cho phép (nên giới hạn domain ở production) |
| `AI_ASSISTANT_ENABLED` | `ai.assistant.enabled` | `true` | Bật/tắt gọi nhà cung cấp AI (khi tắt vẫn dùng hướng dẫn tĩnh) |
| `AI_PROVIDER` | `ai.assistant.provider` | `gemini` | Nhà cung cấp AI: `gemini` hoặc `openai` (OpenAI-compatible) |
| `AI_API_KEY` | `ai.assistant.api-key` | `<YOUR_AI_API_KEY>` | API key (fallback lần lượt qua `GEMINI_API_KEY`, `OPENAI_API_KEY`) |
| `GEMINI_API_KEY` | `ai.assistant.api-key` | `<YOUR_GEMINI_API_KEY>` | Khóa API Gemini thay thế cho `AI_API_KEY` |
| `OPENAI_API_KEY` | `ai.assistant.api-key` | `<YOUR_OPENAI_API_KEY>` | Khóa API OpenAI-compatible thay thế cho `AI_API_KEY` |
| `AI_BASE_URL` | `ai.assistant.base-url` | `<YOUR_CUSTOM_BASE_URL>` (tùy chọn) | Override endpoint API khi dùng proxy hoặc OpenAI-compatible server |
| `AI_MODEL` | `ai.assistant.model` | `gemini-2.5-flash` | Tên model sử dụng cho trợ lý AI |
| `AI_TIMEOUT_SECONDS` | `ai.assistant.timeout-seconds` | `12` | Timeout gọi AI (2–30 giây) |
| `AI_RATE_LIMIT_PER_MIN` | `ai.assistant.rate-limit-per-minute` | `20` | Giới hạn câu hỏi/phút theo IP (1–120) |
| `AI_MAX_QUESTION_LENGTH` | `ai.assistant.max-question-length` | `500` | Độ dài tối đa của câu hỏi (80–1000 ký tự) |
| `AI_MAX_HISTORY_TURNS` | `ai.assistant.max-history-turns` | `6` | Số lượt hội thoại tối đa gửi kèm (0–10) |

Các thuộc tính tải video khác trong `application.properties` / `DownloaderProperties` (có thể override qua Spring relaxed binding hoặc `-D`): `downloader.yt-dlp-path` (`yt-dlp`), `downloader.ffmpeg-location`, `downloader.cookies-file`, `downloader.cookies-from-browser`, `downloader.proxy`, `downloader.work-dir`, `downloader.max-concurrent` (`4`), `downloader.file-ttl-minutes` (`30`), `downloader.probe-timeout-seconds` (`60`), `downloader.process-timeout-seconds` (`600`), `downloader.max-filesize` (`4G`).

### Frontend (`download-video-fe/.env`)

| Biến môi trường | Ví dụ | Mô tả |
| --- | --- | --- |
| `VITE_API_BASE` | `https://<YOUR_BACKEND_DOMAIN>/api` | URL gốc API backend. Nếu bỏ trống: khi chạy local sẽ dùng `<protocol>//<hostname>:8081/api`, khi production sẽ dùng `/api`. |

---

## Tổng quan API

### Video & Hệ thống (`VideoController`, `YouTubeController`, `SystemController`)

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/api/health` | Trạng thái backend, phiên bản `yt-dlp`, khả năng sẵn sàng `ffmpeg`, encoder H.264/HEVC, số tác vụ đang chạy/hàng đợi |
| `GET` | `/api/platforms` | Danh sách 5 nền tảng hỗ trợ kèm tên miền hợp lệ |
| `GET` | `/api/thumbnail?url=...` | Proxy ảnh xem trước an toàn (whitelist CDN, giới hạn `8 MB`, cache 6 giờ) |
| `POST` | `/api/{platform}/preview` | Lấy metadata video (`platform`: `facebook`, `instagram`, `tiktok`, `capcut`, `auto`). Body: `{"url": "..."}` |
| `GET` | `/api/{platform}/download/stream` | SSE stream tiến trình tải (`url`, `quality=best`) |
| `POST` | `/api/youtube/preview` | Lấy metadata video YouTube (kiểm tra chặt URL video cụ thể) |
| `GET` | `/api/youtube/download/stream` | SSE stream tải video YouTube (`url`, `quality=best`, `compat=compatible\|original`) |
| `GET` | `/api/files/{id}` | Tải file kết quả theo `jobId` (hết hạn theo `downloader.file-ttl-minutes`, mặc định 30 phút) |

### Trợ lý AI (`AiAssistantController`)

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/api/assistant/status` | Trạng thái công khai (`available`, `mode`: `ai` / `guide_only`, `maxQuestionLength`, danh sách nền tảng) |
| `POST` | `/api/assistant/ask` | Gửi câu hỏi kèm `context` (`platform`, `stage`, `errorCode`, `quality`) và `history` |
| `POST` | `/api/assistant/stream` | Phiên bản streaming SSE (`delta` chunks, `done`, `error`), hỗ trợ hủy giữa chừng |

---

## Testing & Scripts

### Frontend (`Download-Video-Nhdinh/download-video-fe`)

| Lệnh | Mô tả |
| --- | --- |
| `npm run dev` | Chạy Vite dev server tại cổng `3000` |
| `npm run build` | Build production vào `dist/` (tách chunk `vendor`, `router`, `icons` + tạo service worker PWA) |
| `npm run preview` | Xem trước bản build production tại cổng `4173` |
| `npm test` | Chạy bộ test Vitest (`jsdom` + Testing Library) |
| `npm run test:ui` | Mở giao diện trực quan Vitest UI |

Các file test frontend hiện có:
- `src/App.test.js`
- `src/components/Header/HeaderFooter.test.jsx`
- `src/components/RecentDownloads/RecentDownloads.test.jsx`
- `src/features/platformInteractive.test.jsx`
- `src/i18n/i18nParity.test.js`
- `src/utils/recentHistory.test.js`

### Backend (`Download-Video-Nhdinh/download-video-be`)

```bash
# Chạy bộ test Spring Boot (ApplicationTests.java)
./mvnw test

# Đóng gói file JAR
./mvnw -B package
```

`ApplicationTests.java` kiểm thử nhận diện nền tảng, parse chất lượng & codec, phát hiện vùng watermark CapCut, kiểm tra bảo mật SSRF (`UrlSafety`), làm sạch dữ liệu & rate-limit/fallback của `AiAssistantService`, và trọng số tiến trình `ProgressTracker`.

---

## Ghi chú & Giới hạn đã biết

- **CORS mặc định `*`**: Nên giới hạn `APP_CORS_ALLOWED_ORIGINS` về đúng domain frontend khi chạy production.
- **Phụ thuộc công cụ hệ thống & biến động nền tảng**: Quá trình tải video phụ thuộc vào `yt-dlp`, `ffmpeg` và thay đổi cấu trúc/chính sách chống bot từ YouTube, TikTok, Facebook, Instagram, CapCut. Video riêng tư, giới hạn độ tuổi, chặn khu vực hoặc có DRM sẽ không tải được (và có thể cần cập nhật `yt-dlp` định kỳ).
- **File tải tạm**: Tệp sau khi xử lý chỉ được giữ trong thư mục tạm tối đa `30` phút (`downloader.file-ttl-minutes=30`), sau đó bị xóa tự động và trả về `404`.
- **Tên artifact/cấu trúc thư mục cũ**: Mã nguồn nằm bên trong thư mục con `Download-Video-Nhdinh/`, còn `pom.xml` vẫn giữ `artifactId` là `Facebook` và `package.json` frontend có `name` là `facebook-fe` từ phiên bản đầu tiên.

---

## Tác giả

**Nguyễn Hoàng Dinh** — [@nhdinhdev03](https://github.com/nhdinhdev03)
