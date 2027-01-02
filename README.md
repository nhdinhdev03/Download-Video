# Social Video Downloader (Nhdinh Downloader)

<p align="left">
  <img src="https://img.shields.io/badge/Spring%20Boot-3.5.3-6DB33F?style=flat-square&logo=springboot&logoColor=white" alt="Spring Boot 3.5.3" />
  <img src="https://img.shields.io/badge/Java-17-ED8B00?style=flat-square&logo=openjdk&logoColor=white" alt="Java 17" />
  <img src="https://img.shields.io/badge/React-18.3.1-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18.3.1" />
  <img src="https://img.shields.io/badge/Vite-5.4.20-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 5.4.20" />
  <img src="https://img.shields.io/badge/PWA-Ready-5A0FC8?style=flat-square&logo=pwa&logoColor=white" alt="PWA Ready" />
  <img src="https://img.shields.io/badge/Docker-Multi--Stage-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Multi-Stage" />
  <img src="https://img.shields.io/badge/Vitest-2.1.9-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest 2.1.9" />
  <a href="https://download-video-teal.vercel.app"><img src="https://img.shields.io/badge/Live%20Demo-Vercel-000000?style=flat-square&logo=vercel&logoColor=white" alt="Live Demo on Vercel" /></a>
</p>

**Social Video Downloader** (display name: **Nhdinh Downloader**) is a full-stack web application for previewing and downloading video and audio from **5 social media platforms**: **YouTube**, **TikTok**, **Facebook**, **Instagram**, and **CapCut** (with template watermark detection and cleanup). It pairs a **React + Vite PWA** frontend with a **Spring Boot 3.5.3 + `yt-dlp` + `ffmpeg`** backend, streams real-time progress over **Server-Sent Events (SSE)**, and includes a built-in **AI troubleshooting assistant**.

- **Repository:** [nhdinhdev03/social-video-downloader](https://github.com/nhdinhdev03/social-video-downloader)
- **Live Frontend Demo:** [download-video-teal.vercel.app](https://download-video-teal.vercel.app)

> [!NOTE]
> The frontend includes deployment configs for both **Vercel** (`vercel.json`) and **Netlify** (`netlify.toml`). Live preview and download require a running Spring Boot backend (with `yt-dlp` and `ffmpeg`) wired via `VITE_API_BASE` or a `/api` reverse proxy.

---

## Table of Contents

- [Key Features](#key-features)
- [System Architecture](#system-architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Overview](#api-overview)
- [Testing & Scripts](#testing--scripts)
- [Notes & Known Limitations](#notes--known-limitations)
- [Author](#author)

---

## Key Features

### 1. Five Supported Platforms (`Platform` enum)
- **YouTube** (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `music.youtube.com`, `youtu.be`) — dedicated controller (`/api/youtube/*`), strict video-URL validation (`/watch?v=`, `/shorts/`, `/embed/`, `/live/`, `youtu.be/<id>`), and `compatible` vs. `original` codec modes.
- **TikTok** (`tiktok.com`, including short links such as `vt.tiktok.com`).
- **Facebook** (`facebook.com`, `fb.watch`, `fb.com`).
- **Instagram** (`instagram.com`, `instagr.am`).
- **CapCut** (`capcut.com`) — custom `CapCutService` (parses SSR metadata from `__MODERN_ROUTER_DATA__` / `__MODERN_SSR_DATA__`) and `CapCutWatermarkCleaner` (detects static or jumping corner watermarks and builds timed `ffmpeg delogo` filters).
- Automatically extracts valid URLs from pasted share captions (`VideoController.cleanUrl`) and supports auto-detection routes (`/api/auto/*`).

### 2. Quality Selection & Real-Time SSE Progress
- Supported quality presets (`Quality` enum): `best`, `8k` (`4320p`), `4k` (`2160p`), `2k` (`1440p`), `1080p`, `720p`, `480p`, `360p`, `240p`, `144p`, and `audio` / `mp3`.
- Never advertises resolutions higher than the source stream (portrait videos are classified by their shorter side).
- For public YouTube videos, the server can reuse extractor data from a preview for two minutes when the download URL matches exactly. This memory cache holds up to 16 entries of 512 KiB each and is disabled when server cookies are configured.
- Streams download progress over **SSE** (`stage`, `progress` with speed/ETA, `ping` heartbeat every 12 seconds, `done` with `downloadUrl`, or structured `error` codes).
- Emits RFC 6266 `Content-Disposition` headers (ASCII fallback + `filename*=UTF-8''...`) for reliable downloads of non-ASCII / emoji filenames across iOS Safari, Android Chrome, and WebViews.

### 3. SSRF-Safe Thumbnail Proxy
- `GET /api/thumbnail?url=...` proxies preview images from platform CDNs to avoid cross-site blocking (notably on Instagram and Facebook).
- `UrlSafety` enforces public HTTPS URLs, a host allowlist (`THUMB_HOSTS`), private/loopback IP blocking, controlled redirects, and an `8 MB` size limit.

### 4. AI Troubleshooting Assistant (`AiAssistantController`, `AiAssistantService`)
- Operates in two modes: **AI mode** via `AiProviderClient` (**Gemini REST API** defaulting to `gemini-2.5-flash`, or any **OpenAI-compatible Chat Completions** endpoint) and **Guide-only mode** (deterministic fallback backed by `AiSupportKnowledge` when no API key is set).
- Sanitizes prompts before outbound calls (strips URLs, cookies, Bearer/API tokens, emails, stack traces, and HTML tags), enforces per-IP rate limiting, and caps conversation history turns.
- Provides both standard (`POST /api/assistant/ask`) and SSE streaming (`POST /api/assistant/stream`) responses, plus suggested UI actions (`START_GUIDED_TOUR`, `OPEN_DEVELOPER_XRAY`, `REDUCE_ANIMATIONS`).

### 5. PWA Frontend, 8 Languages & UX Enhancements
- **Progressive Web App (PWA)** powered by `vite-plugin-pwa` (Workbox caching, `autoUpdate`, light `#f4f6fc` launch background and blue-violet accents by default).
- **8-language i18n:** Vietnamese (`vi`, default), English (`en`), Simplified Chinese (`zh`), Japanese (`ja`), Korean (`ko`), Thai (`th`), Indonesian (`id`), and Spanish (`es`) — verified with a key-parity test (`i18nParity.test.js`).
- Includes **Recent Downloads** (`useRecentDownloads`, `recentHistory.js`), **Guided Tour** (`features/guided-tour`), **Developer X-Ray** (`features/developer-xray`), **Performance Mode** (`features/performance`), and a dedicated **Guide** page (`/guide`).

---

## System Architecture

```mermaid
flowchart LR
    U["User / Browser"] --> FE["Frontend (React 18 + Vite PWA)"]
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
    AI -->|"Optional (when API key is set)"| LLM["Gemini / OpenAI-compatible API"]
    JOB --> Temp["Temp WorkDir (default 30 min TTL)"]
```

---

## Tech Stack

### Backend (`Download-Video-Nhdinh/download-video-be`)

| Component | Technology / Library | Version (`pom.xml` / `Dockerfile`) |
| :--- | :--- | :--- |
| **Framework** | Spring Boot (`web`, `actuator`, `test`) | `3.5.3` |
| **Language / Runtime** | Java (Eclipse Temurin) | `17` |
| **Build Tool** | Apache Maven / Maven Wrapper | `3.9` (wrapper `3.3.2`, Maven `3.9.10`) |
| **Video Extractor** | `yt-dlp` | Installed via `pip` in `/opt/yt-dlp` (Docker) |
| **Media Processor** | `ffmpeg` | `apt-get` (`eclipse-temurin:17-jre-jammy`) |
| **Containerization** | Docker multi-stage build | `maven:3.9-eclipse-temurin-17` -> `eclipse-temurin:17-jre-jammy` |

### Frontend (`Download-Video-Nhdinh/download-video-fe`)

| Component | Technology / Library | Version (`package.json`) |
| :--- | :--- | :--- |
| **UI Framework** | React / React DOM | `^18.3.1` |
| **Routing** | `react-router-dom` | `^7.6.3` |
| **Build Tool** | Vite + `@vitejs/plugin-react-swc` | `^5.4.20` / `^3.11.0` |
| **PWA** | `vite-plugin-pwa` (Workbox) | `^0.20.5` |
| **Icons** | `react-icons` | `^5.5.0` |
| **Styling** | Sass (`sass`), PostCSS, Autoprefixer | `^1.93.2` / `^8.5.6` / `^10.4.21` |
| **Testing** | Vitest, `@vitest/ui`, `jsdom`, Testing Library | `^2.1.9` / `^25.0.1` / `@testing-library/react ^16.3.0` |
| **Deployment** | Vercel (`vercel.json`), Netlify (`netlify.toml`) | Vite SPA + caching & security headers |

---

## Project Structure

```text
social-video-downloader/
└── Download-Video-Nhdinh/
    ├── download-video-be/
    │   ├── .mvn/wrapper/                  # Maven Wrapper config (3.9.10)
    │   ├── src/
    │   │   ├── main/java/video/example/com/
    │   │   │   ├── config/                # AiAssistantProperties, DownloaderProperties, WebConfig
    │   │   │   ├── controller/            # VideoController, YouTubeController, SystemController,
    │   │   │   │                          # AiAssistantController, ApiExceptionHandler, ControllerSupport
    │   │   │   ├── model/                 # Platform, Quality, VideoInfo, ErrorCode, ApiException
    │   │   │   ├── service/               # YtDlpService, CapCutService, CapCutWatermarkCleaner,
    │   │   │   │                          # DownloadJobService, AiAssistantService, AiProviderClient,
    │   │   │   │                          # AiSupportKnowledge, ErrorTranslator, ProgressTracker,
    │   │   │   │                          # SlidingWindowLimiter, UrlSafety, DownloadListener
    │   │   │   └── Application.java
    │   │   ├── main/resources/
    │   │   │   └── application.properties # Default port 8081 & env var bindings
    │   │   └── test/java/video/example/com/
    │   │       └── ApplicationTests.java  # Spring Boot unit & context tests
    │   ├── Dockerfile                     # Multi-stage image with ffmpeg, python3, and yt-dlp
    │   ├── mvnw / mvnw.cmd
    │   └── pom.xml
    └── download-video-fe/
        ├── public/                        # Favicons, logos, manifest.json, _redirects, robots.txt, sitemap.xml
        ├── src/
        │   ├── components/                # AiAssistant, CopyrightNotice, CoverStage, DownloaderShell,
        │   │                              # ErrorBoundary, FloatingSupportDock, Footer, Header, RecentDownloads, Shared
        │   ├── config/                    # contact.js, navigation.js, platforms.js
        │   ├── features/                  # ai-assistant, developer-xray, guided-tour, performance
        │   ├── hooks/                     # useDownloader, useRecentDownloads, useServerHealth, useClipboardCopy, ...
        │   ├── i18n/                      # I18nContext, languages.js, translations/ (8 locales), i18nParity.test.js
        │   ├── layouts/                   # MainLayout.jsx / .scss
        │   ├── pages/                     # Home, Guide, NotFound
        │   ├── shared/                    # Shared components & services
        │   ├── styles/                    # uupm.scss
        │   ├── utils/                     # api.js, formatOptions.js, keyboard.js, recentHistory.js, validateUrl.js
        │   ├── App.jsx                    # Lazy-loaded route definitions
        │   └── index.jsx                  # React entry point
        ├── index.html
        ├── netlify.toml
        ├── package.json
        ├── postcss.config.js
        ├── vercel.json
        └── vite.config.js                 # SWC, PWA, path aliases, port 3000 & Vitest config
```

---

## Getting Started

### Prerequisites
- **Backend:** Java `17`, Maven (or `./mvnw`), **`yt-dlp`**, and **`ffmpeg`** in `PATH` — *or* simply **Docker**.
- **Frontend:** Node.js `>= 18` (matches `NODE_VERSION = "18"` in `netlify.toml`) and `npm`.

### 1. Clone the Repository

```bash
git clone https://github.com/nhdinhdev03/social-video-downloader.git
cd social-video-downloader
```

### 2. Run the Backend (port `8081`)

**Option A — Maven Wrapper** (requires local `yt-dlp` and `ffmpeg`):

```bash
cd Download-Video-Nhdinh/download-video-be
./mvnw spring-boot:run
```

<sub>On Windows, use `mvnw.cmd spring-boot:run`.</sub>

**Option B — Docker** (bundles `ffmpeg`, `python3`, and `yt-dlp`):

```bash
cd Download-Video-Nhdinh/download-video-be
docker build -t social-video-downloader-be .
docker run -p 8081:8081 \
  -e APP_CORS_ALLOWED_ORIGINS="http://localhost:3000" \
  -e AI_API_KEY="<YOUR_AI_API_KEY>" \
  social-video-downloader-be
```

Verify the backend is healthy at `http://localhost:8081/api/health`.

### 3. Run the Frontend (port `3000`)

```bash
cd Download-Video-Nhdinh/download-video-fe
npm install
npm run dev
```

When running on `localhost`, `src/utils/api.js` automatically targets `http://localhost:8081/api` if `VITE_API_BASE` is unset.

---

## Environment Variables

> [!CAUTION]
> **Never commit API keys or `.env` files containing secrets.** Always use placeholders in example configs and inject real values via runtime environment variables.

### Backend (`application.properties`)

| Environment Variable | Spring Property | Example / Default | Description |
| :--- | :--- | :--- | :--- |
| `APP_CORS_ALLOWED_ORIGINS` | `app.cors.allowed-origins` | `<YOUR_FRONTEND_ORIGIN>` (default `*`) | Allowed CORS origins (restrict in production) |
| `AI_ASSISTANT_ENABLED` | `ai.assistant.enabled` | `true` | Toggle external LLM calls (static guide still works when `false`) |
| `AI_PROVIDER` | `ai.assistant.provider` | `gemini` | Provider selector: `gemini` or `openai` (OpenAI-compatible) |
| `AI_API_KEY` | `ai.assistant.api-key` | `<YOUR_AI_API_KEY>` | Primary API key (falls back to `GEMINI_API_KEY`, then `OPENAI_API_KEY`) |
| `GEMINI_API_KEY` | `ai.assistant.api-key` | `<YOUR_GEMINI_API_KEY>` | Alternate Gemini API key |
| `OPENAI_API_KEY` | `ai.assistant.api-key` | `<YOUR_OPENAI_API_KEY>` | Alternate OpenAI-compatible API key |
| `AI_BASE_URL` | `ai.assistant.base-url` | `<YOUR_CUSTOM_BASE_URL>` (optional) | Custom base URL for proxies or OpenAI-compatible servers |
| `AI_MODEL` | `ai.assistant.model` | `gemini-2.5-flash` | Model name for the troubleshooting assistant |
| `AI_TIMEOUT_SECONDS` | `ai.assistant.timeout-seconds` | `12` | Outbound AI timeout (`2`–`30` s) |
| `AI_RATE_LIMIT_PER_MIN` | `ai.assistant.rate-limit-per-minute` | `20` | Max requests per minute per IP (`1`–`120`) |
| `AI_MAX_QUESTION_LENGTH` | `ai.assistant.max-question-length` | `500` | Max question length (`80`–`1000` chars) |
| `AI_MAX_HISTORY_TURNS` | `ai.assistant.max-history-turns` | `6` | Max conversation turns included (`0`–`10`) |

Additional downloader properties in `application.properties` / `DownloaderProperties` (overridable via Spring relaxed binding or `-D` flags): `downloader.yt-dlp-path` (`yt-dlp`), `downloader.ffmpeg-location`, `downloader.cookies-file`, `downloader.cookies-from-browser`, `downloader.proxy`, `downloader.work-dir`, `downloader.max-concurrent` (`4`), `downloader.file-ttl-minutes` (`30`), `downloader.probe-timeout-seconds` (`60`), `downloader.process-timeout-seconds` (`600`), and `downloader.max-filesize` (`4G`).

### Frontend (`download-video-fe/.env`)

| Environment Variable | Example | Description |
| :--- | :--- | :--- |
| `VITE_API_BASE` | `https://<YOUR_BACKEND_DOMAIN>/api` | Backend API base URL. When empty, defaults to `<protocol>//<hostname>:8081/api` locally and `/api` in production. |

---

## API Overview

### Video & System (`VideoController`, `YouTubeController`, `SystemController`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Backend health, `yt-dlp` version, `ffmpeg` & H.264/HEVC encoder availability, active/queued job counts |
| `GET` | `/api/platforms` | Lists the 5 supported platforms and allowed domains |
| `GET` | `/api/thumbnail?url=...` | SSRF-safe CDN image proxy (host allowlist, `8 MB` cap, 6-hour cache) |
| `POST` | `/api/{platform}/preview` | Fetches video metadata (`platform`: `facebook`, `instagram`, `tiktok`, `capcut`, `auto`). Body: `{"url": "..."}` |
| `GET` | `/api/{platform}/download/stream` | SSE download progress stream (`url`, `quality=best`) |
| `POST` | `/api/youtube/preview` | Fetches YouTube metadata with strict video-URL checks |
| `GET` | `/api/youtube/download/stream` | SSE YouTube download stream (`url`, `quality=best`, `compat=compatible\|original`) |
| `GET` | `/api/files/{id}` | Downloads finished media by `jobId` (expires per `downloader.file-ttl-minutes`, default 30 min) |

### AI Assistant (`AiAssistantController`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/assistant/status` | Public availability metadata (`available`, `mode`: `ai` / `guide_only`, `maxQuestionLength`, platforms) |
| `POST` | `/api/assistant/ask` | Sends a question with `context` (`platform`, `stage`, `errorCode`, `quality`) and `history` |
| `POST` | `/api/assistant/stream` | SSE streaming variant (`delta` chunks, `done`, `error`) with cancellation support |

---

## Testing & Scripts

### Frontend (`Download-Video-Nhdinh/download-video-fe`)

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts Vite dev server on port `3000` |
| `npm run build` | Builds production assets into `dist/` (chunks: `vendor`, `router`, `icons` + PWA service worker) |
| `npm run preview` | Previews `dist/` on port `4173` |
| `npm test` | Runs Vitest suite (`jsdom` + Testing Library) |
| `npm run test:ui` | Opens interactive Vitest UI |

Current frontend test suites:
- `src/App.test.js`
- `src/components/Header/HeaderFooter.test.jsx`
- `src/components/RecentDownloads/RecentDownloads.test.jsx`
- `src/features/platformInteractive.test.jsx`
- `src/i18n/i18nParity.test.js`
- `src/utils/recentHistory.test.js`

### Backend (`Download-Video-Nhdinh/download-video-be`)

```bash
# Run Spring Boot tests (ApplicationTests.java)
./mvnw test

# Package JAR
./mvnw -B package
```

`ApplicationTests.java` covers platform detection, quality & codec parsing, CapCut watermark region detection, `UrlSafety` SSRF checks, `AiAssistantService` sanitization/rate-limiting/fallback, and `ProgressTracker` weighting.

---

## Notes & Known Limitations

- **Default wildcard CORS (`*`):** Always restrict `APP_CORS_ALLOWED_ORIGINS` to your production frontend origin(s).
- **External extractor & platform changes:** Downloads rely on `yt-dlp`, `ffmpeg`, and upstream platform anti-bot behavior across YouTube, TikTok, Facebook, Instagram, and CapCut. Private, age-restricted, geo-blocked, or DRM-protected videos cannot be downloaded, and `yt-dlp` may need periodic updates.
- **Ephemeral download storage:** Completed files remain in the temporary work directory for `30` minutes (`downloader.file-ttl-minutes=30`) before automatic deletion (`404` thereafter).
- **Legacy artifact names:** Source code resides under `Download-Video-Nhdinh/`, while `pom.xml` retains `artifactId` `Facebook` and the frontend `package.json` keeps `name` `facebook-fe` from the initial version.

---

## Author

**Nguyen Hoang Dinh** — [@nhdinhdev03](https://github.com/nhdinhdev03)
