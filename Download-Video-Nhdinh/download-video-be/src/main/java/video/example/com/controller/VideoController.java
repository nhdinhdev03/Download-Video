package video.example.com.controller;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import jakarta.servlet.http.HttpServletResponse;
import video.example.com.config.DownloaderProperties;
import video.example.com.model.ApiException;
import video.example.com.model.ErrorCode;
import video.example.com.model.Platform;
import video.example.com.model.Quality;
import video.example.com.model.VideoInfo;
import video.example.com.service.AnalyticsService;
import video.example.com.service.CapCutService;
import video.example.com.service.DownloadJobService;
import video.example.com.service.DownloadListener;
import video.example.com.service.YtDlpService;

/**
 * One API for every platform:
 * <ul>
 * <li>POST /api/{platform}/preview {"url": "..."}: the video's details</li>
 * <li>GET /api/{platform}/download/stream?url=&quality=: server-sent progress, ends with the file id</li>
 * <li>GET /api/files/{id}: the finished file</li>
 * </ul>
 * {platform} is facebook, instagram, tiktok, capcut, or auto (detected from the link).
 */
@RestController
@RequestMapping("/api")
public class VideoController {

    private static final Logger log = LoggerFactory.getLogger(VideoController.class);
    private static final Pattern BARE_PLATFORM_URL = Pattern.compile(
            "(?i)\\b((?:[a-z0-9-]+\\.)*(?:tiktok\\.com|facebook\\.com|fb\\.watch|fb\\.com|instagram\\.com|instagr\\.am|capcut\\.com|youtube\\.com|youtu\\.be)/\\S*)");
    private static final int MAX_SAFE_FILENAME_LEN = 120;

    private final YtDlpService ytDlp;
    private final CapCutService capCut;
    private final DownloadJobService jobs;
    private final DownloaderProperties props;
    private final AnalyticsService analytics;

    public VideoController(YtDlpService ytDlp, CapCutService capCut, DownloadJobService jobs,
            DownloaderProperties props, AnalyticsService analytics) {
        this.ytDlp = ytDlp;
        this.capCut = capCut;
        this.jobs = jobs;
        this.props = props;
        this.analytics = analytics;
    }

    @PostMapping("/{platform}/preview")
    public VideoInfo preview(@PathVariable String platform, @RequestBody(required = false) Map<String, String> body) {
        String url = body == null ? null : body.get("url");
        String clean = cleanUrl(url);
        Platform p = resolve(platform, clean);
        return p == Platform.CAPCUT ? capCut.probe(clean) : ytDlp.probe(p, clean);
    }

    public record DownloadTarget(
            Platform platform,
            String cleanUrl,
            Quality quality,
            boolean originalCodec,
            String clickId) {
        public DownloadTarget(Platform platform, String cleanUrl, Quality quality) {
            this(platform, cleanUrl, quality, false, null);
        }

        public DownloadTarget(Platform platform, String cleanUrl, Quality quality, boolean originalCodec) {
            this(platform, cleanUrl, quality, originalCodec, null);
        }
    }

    @FunctionalInterface
    public interface TargetResolver {
        DownloadTarget resolve();
    }

    @GetMapping(value = "/{platform}/download/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(@PathVariable String platform, @RequestParam(required = false) String url,
            @RequestParam(required = false, defaultValue = "best") String quality,
            @RequestParam(required = false) String clickId, HttpServletResponse response) {
        Platform fallbackPlatform = Platform.fromId(platform).orElse(null);
        return openDownloadStream(() -> {
            String clean = cleanUrl(url);
            Platform p = resolve(platform, clean);
            Quality q = Quality.parse(quality);
            return new DownloadTarget(p, clean, q, false, clickId);
        }, fallbackPlatform, clickId, response);
    }

    SseEmitter openDownloadStream(TargetResolver targetResolver, HttpServletResponse response) {
        return openDownloadStream(targetResolver, null, null, response);
    }

    SseEmitter openDownloadStream(TargetResolver targetResolver, Platform fallbackPlatform, String fallbackClickId,
            HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-cache, no-transform");
        response.setHeader("X-Accel-Buffering", "no");

        SseEmitter emitter = new SseEmitter((props.processTimeoutSeconds() + 120) * 1000L);
        AtomicReference<DownloadJobService.Job> jobRef = new AtomicReference<>();
        AtomicReference<DownloadTarget> resolvedTarget = new AtomicReference<>();
        AtomicBoolean closed = new AtomicBoolean(false);
        Map<String, Object> extraMeta = new LinkedHashMap<>();

        Runnable cancel = () -> {
            if (closed.compareAndSet(false, true)) {
                DownloadJobService.Job job = jobRef.get();
                if (job != null && !job.isFinished()) {
                    job.cancel();
                }
            }
        };
        emitter.onCompletion(cancel);
        emitter.onTimeout(() -> {
            cancel.run();
            try {
                emitter.complete();
            } catch (IllegalStateException ignored) {
                // already completed
            }
        });
        emitter.onError(e -> cancel.run());

        DownloadListener listener = new DownloadListener() {
            private final Object sendLock = new Object();
            private int lastPercent = -1;
            private String lastSpeed;
            private String lastEta;

            @Override
            public void onStage(String stage) {
                send(Map.of("type", "stage", "stage", stage));
            }

            @Override
            public void onProgress(int percent, String speed, String eta) {
                synchronized (sendLock) {
                    if (percent == lastPercent
                            && java.util.Objects.equals(speed, lastSpeed)
                            && java.util.Objects.equals(eta, lastEta)) {
                        return;
                    }
                    lastPercent = percent;
                    lastSpeed = speed;
                    lastEta = eta;
                }
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("type", "progress");
                m.put("percent", percent);
                if (speed != null) {
                    m.put("speed", speed);
                }
                if (eta != null) {
                    m.put("eta", eta);
                }
                send(m);
            }

            @Override
            public void onMeta(String key, Object value) {
                synchronized (sendLock) {
                    if (key != null && value != null) {
                        extraMeta.put(key, value);
                    }
                }
            }

            @Override
            public void onDone(String jobId, Path file, long size) {
                DownloadTarget target = resolvedTarget.get();
                if (target != null) {
                    analytics.recordDownloadOutcome(target.clickId(), target.platform(), true);
                } else if (fallbackPlatform != null) {
                    analytics.recordDownloadOutcome(fallbackClickId, fallbackPlatform, true);
                }
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("type", "done");
                m.put("id", jobId);
                m.put("filename", sanitizeDownloadFilename(file.getFileName().toString()));
                m.put("size", size);
                m.put("downloadUrl", "/api/files/" + jobId);
                synchronized (sendLock) {
                    m.putAll(extraMeta);
                }
                send(m);
                finish();
            }

            @Override
            public void onError(String message) {
                onError(ErrorCode.PROCESSING_FAILED, message);
            }

            @Override
            public void onError(String code, String message) {
                DownloadTarget target = resolvedTarget.get();
                if (target != null) {
                    analytics.recordDownloadOutcome(target.clickId(), target.platform(), false);
                } else if (fallbackPlatform != null) {
                    analytics.recordDownloadOutcome(fallbackClickId, fallbackPlatform, false);
                }
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("type", "error");
                m.put("message", message);
                if (code != null && !code.isBlank()) {
                    m.put("code", code);
                }
                send(m);
                finish();
            }

            private void send(Map<String, ?> data) {
                synchronized (sendLock) {
                    if (closed.get()) {
                        return;
                    }
                    try {
                        emitter.send(SseEmitter.event().data(data, MediaType.APPLICATION_JSON));
                    } catch (Exception e) {
                        if (ApiExceptionHandler.isClientDisconnect(e)
                                || e instanceof IOException
                                || e instanceof IllegalStateException) {
                            log.debug("SSE client disconnected during stream: {}", e.getMessage());
                        } else {
                            log.warn("SSE send failed: {}", e.getMessage());
                        }
                        // The browser went away: stop the work it no longer waits for.
                        cancel.run();
                    }
                }
            }

            private void finish() {
                synchronized (sendLock) {
                    if (closed.compareAndSet(false, true)) {
                        try {
                            emitter.complete();
                        } catch (IllegalStateException ignored) {
                            // already completed
                        }
                    }
                }
            }
        };

        try {
            DownloadTarget target = targetResolver.resolve();
            resolvedTarget.set(target);
            jobRef.set(jobs.submit(target.platform(), target.cleanUrl(), target.quality(),
                    target.originalCodec(), listener));
        } catch (ApiException e) {
            listener.onError(e.code() != null ? e.code() : ErrorCode.PROCESSING_FAILED, e.getMessage());
        } catch (Exception e) {
            log.error("Could not start download", e);
            listener.onError(ErrorCode.PROCESSING_FAILED, "Không bắt đầu tải được. Hãy thử lại.");
        }
        return emitter;
    }

    @GetMapping("/files/{id}")
    public ResponseEntity<Resource> file(@PathVariable String id) {
        DownloadJobService.Job job = jobs.find(id)
                .filter(DownloadJobService.Job::hasFile)
                .orElseThrow(() -> new ApiException(404, "Tệp đã hết hạn hoặc không tồn tại. Hãy tải lại video."));
        Path file = job.file();
        String name = sanitizeDownloadFilename(file.getFileName().toString());
        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(name, StandardCharsets.UTF_8)
                .build();
        ResponseEntity.BodyBuilder builder = ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
                .contentType(mediaTypeFor(name));
        try {
            builder.contentLength(Files.size(file));
        } catch (IOException ignored) {
            // Spring will stream without explicit length if unavailable
        }
        return builder.body(new FileSystemResource(file));
    }

    // ---------------------------------------------------------------- helpers

    public static String cleanUrl(String url) {
        if (url == null || url.isBlank()) {
            throw new ApiException(400, ErrorCode.INVALID_URL, "Hãy dán link video vào ô nhập.");
        }
        String u = url.trim();
        // People often paste the share text around the link: keep only the first http(s) URL.
        int start = u.indexOf("http://");
        int startS = u.indexOf("https://");
        if (startS >= 0 && (start < 0 || startS < start)) {
            start = startS;
        }
        if (start >= 0) {
            u = u.substring(start).split("\\s+")[0];
        } else {
            Matcher bare = BARE_PLATFORM_URL.matcher(u);
            if (!bare.find()) {
                throw new ApiException(400, ErrorCode.INVALID_URL, "Link phải bắt đầu bằng https://");
            }
            u = "https://" + bare.group(1);
        }
        u = u.replaceAll("[,;.)\\]\"'<>!?]+$", "");
        if (u.length() > Platform.MAX_URL_LENGTH) {
            throw new ApiException(400, ErrorCode.INVALID_URL, "Link quá dài.");
        }
        return u;
    }

    static Platform resolve(String platformId, String url) {
        if ("auto".equalsIgnoreCase(platformId)) {
            return Platform.detect(url).orElseThrow(() -> new ApiException(400, ErrorCode.UNSUPPORTED_PLATFORM,
                    "Chưa hỗ trợ trang này. Hãy dùng link TikTok, Facebook, Instagram hoặc CapCut."));
        }
        Platform p = Platform.fromId(platformId)
                .orElseThrow(() -> new ApiException(404, ErrorCode.UNSUPPORTED_PLATFORM,
                        "Nền tảng \"" + platformId + "\" chưa được hỗ trợ."));
        if (!p.matches(url)) {
            Platform other = Platform.detect(url).orElse(null);
            if (other != null) {
                throw new ApiException(400, ErrorCode.UNSUPPORTED_PLATFORM, "Đây là link " + other.displayName()
                        + ", không phải " + p.displayName() + ". Hãy mở trang tải " + other.displayName() + ".");
            }
            throw new ApiException(400, ErrorCode.INVALID_URL,
                    "Link không phải video " + p.displayName() + ". Hãy kiểm tra lại.");
        }
        return p;
    }

    public static String sanitizeDownloadFilename(String rawName) {
        if (rawName == null || rawName.isBlank()) {
            return "video.mp4";
        }
        String name = rawName.replaceAll("[\\\\/]+", " ");
        name = name.replaceAll("[<>:\"|?*\\p{Cntrl}]", " ");
        name = name.replaceAll("\\s+", " ").trim();
        while (name.startsWith(".")) {
            name = name.substring(1).trim();
        }
        if (name.isEmpty()) {
            return "video.mp4";
        }

        String base = name;
        String ext = "";
        int dot = name.lastIndexOf('.');
        if (dot > 0 && dot >= name.length() - 6) {
            base = name.substring(0, dot).trim();
            ext = name.substring(dot).trim();
        }
        while (base.endsWith(".") || base.endsWith(" ")) {
            base = base.substring(0, base.length() - 1);
        }
        if (base.isEmpty()) {
            base = "video";
        }
        int maxBase = Math.max(16, MAX_SAFE_FILENAME_LEN - ext.length());
        if (base.length() > maxBase) {
            base = base.substring(0, maxBase).trim();
            while (base.endsWith(".") || base.endsWith(" ")) {
                base = base.substring(0, base.length() - 1);
            }
        }
        return base + ext;
    }

    private static MediaType mediaTypeFor(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".mp4")) {
            return MediaType.parseMediaType("video/mp4");
        }
        if (n.endsWith(".mkv")) {
            return MediaType.parseMediaType("video/x-matroska");
        }
        if (n.endsWith(".webm")) {
            return MediaType.parseMediaType("video/webm");
        }
        if (n.endsWith(".mp3")) {
            return MediaType.parseMediaType("audio/mpeg");
        }
        if (n.endsWith(".m4a")) {
            return MediaType.parseMediaType("audio/mp4");
        }
        return MediaType.APPLICATION_OCTET_STREAM;
    }
}
