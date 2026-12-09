package video.example.com.service;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Comparator;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import video.example.com.config.DownloaderProperties;
import video.example.com.model.ApiException;
import video.example.com.model.ErrorCode;
import video.example.com.model.Platform;
import video.example.com.model.Quality;
import video.example.com.model.VideoInfo;

/**
 * Extracts and downloads watermark-free CapCut template videos directly from CapCut's SSR
 * template-detail metadata, then runs GPU-accelerated H.264 compatibility conversion if needed.
 */
@Service
public class CapCutService {

    private static final Logger log = LoggerFactory.getLogger(CapCutService.class);

    private static final String USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    private static final Pattern ROUTER_DATA_PATTERN = Pattern.compile(
            "<script[^>]*id=\"__MODERN_ROUTER_DATA__\"[^>]*>(.*?)</script>", Pattern.DOTALL);
    private static final Pattern SSR_DATA_PATTERN = Pattern.compile(
            "<script[^>]*id=\"__MODERN_SSR_DATA__\"[^>]*>(.*?)</script>", Pattern.DOTALL);
    private static final Pattern TEMPLATE_ID_PATH = Pattern.compile("/template-detail/(\\d+)");
    private static final Pattern TEMPLATE_ID_QUERY = Pattern.compile("[?&]template_id=(\\d+)");

    private static final long CACHE_MS = 10 * 60 * 1000L;
    private static final int CACHE_MAX = 200;
    private static final int MAX_HTML_BYTES = 5 * 1024 * 1024;
    private static final long DEFAULT_MAX_FILESIZE = 2L * 1024 * 1024 * 1024;

    private static final HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(12))
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();

    private final ObjectMapper mapper;
    private final YtDlpService ytDlpService;
    private final CapCutWatermarkCleaner watermarkCleaner;
    private final DownloaderProperties props;
    private final Map<String, CachedTemplate> cache = new ConcurrentHashMap<>();

    public record CapCutTemplate(VideoInfo info, String videoUrl) {
    }

    private record CachedTemplate(CapCutTemplate template, long at) {
    }

    public CapCutService(ObjectMapper mapper, YtDlpService ytDlpService,
            CapCutWatermarkCleaner watermarkCleaner, DownloaderProperties props) {
        this.mapper = mapper;
        this.ytDlpService = ytDlpService;
        this.watermarkCleaner = watermarkCleaner;
        this.props = props;
    }

    public VideoInfo probe(String url) {
        return resolveTemplate(url).info();
    }

    public Path download(String url, Quality quality, Path dir, DownloadListener listener,
            Consumer<Process> processSink) throws IOException, InterruptedException {
        Files.createDirectories(dir);
        CapCutTemplate tpl = resolveTemplate(url);

        String safeTitle = sanitizeFilename(tpl.info().title());
        Path rawFile = dir.resolve(safeTitle + ".mp4");

        listener.onStage("downloading");
        downloadStream(tpl.videoUrl(), rawFile, listener);

        if (quality.isAudio()) {
            return ytDlpService.extractMp3(rawFile, listener, processSink);
        }
        if (ytDlpService.ffmpegAvailable()) {
            listener.onStage("cleaning");
            List<CapCutWatermarkCleaner.WatermarkRegion> regions = watermarkCleaner.detect(rawFile, processSink);
            String scaleFilter = (quality.height() > 0 && tpl.info().height() != null
                    && tpl.info().height() > quality.height())
                    ? "scale=-2:'min(ih," + quality.height() + ")'"
                    : null;
            if (!regions.isEmpty()) {
                String delogoFilter = regions.stream()
                        .map(CapCutWatermarkCleaner.WatermarkRegion::toDelogoFilter)
                        .collect(Collectors.joining(","));
                String combined = scaleFilter != null ? delogoFilter + "," + scaleFilter : delogoFilter;
                return ytDlpService.transcodeToH264(rawFile, combined, listener, processSink);
            }
            if (scaleFilter != null) {
                return ytDlpService.transcodeToH264(rawFile, scaleFilter, listener, processSink);
            }
            return ytDlpService.ensureH264Compatible(rawFile, listener, processSink);
        }
        return rawFile;
    }

    // ---------------------------------------------------------------- extraction

    private CapCutTemplate resolveTemplate(String url) {
        CachedTemplate cached = cache.get(url);
        if (cached != null && System.currentTimeMillis() - cached.at() < CACHE_MS) {
            return cached.template();
        }
        try {
            HttpResponse<InputStream> res = UrlSafety.sendFollowingSafeRedirects(
                    HTTP,
                    URI.create(url),
                    Platform.CAPCUT.hosts(),
                    Duration.ofSeconds(20),
                    Map.of(
                            "User-Agent", USER_AGENT,
                            "Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                            "Accept-Language", "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"),
                    5);
            String html;
            try (InputStream in = res.body()) {
                if (res.statusCode() != 200) {
                    throw new ApiException(422, ErrorCode.VIDEO_UNAVAILABLE,
                            "Không mở được liên kết CapCut này. Hãy kiểm tra lại link mẫu.");
                }
                byte[] bytes = in.readNBytes(MAX_HTML_BYTES + 1);
                if (bytes.length == 0 || bytes.length > MAX_HTML_BYTES) {
                    throw new ApiException(422, ErrorCode.VIDEO_UNAVAILABLE,
                            "Không mở được liên kết CapCut này. Hãy kiểm tra lại link mẫu.");
                }
                html = new String(bytes, StandardCharsets.UTF_8);
            }
            if (html.isBlank()) {
                throw new ApiException(422, ErrorCode.VIDEO_UNAVAILABLE,
                        "Không mở được liên kết CapCut này. Hãy kiểm tra lại link mẫu.");
            }
            String finalUrl = res.uri() != null ? res.uri().toString() : url;
            String expectedId = extractTemplateId(finalUrl);
            CapCutTemplate tpl = parseTemplateFromHtml(html, expectedId, finalUrl);
            pruneCache();
            cache.put(url, new CachedTemplate(tpl, System.currentTimeMillis()));
            return tpl;
        } catch (ApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(503, "Máy chủ đang dừng. Hãy thử lại sau.");
        } catch (Exception e) {
            log.warn("CapCut probe failed for {}: {}", UrlSafety.redactForLog(url), e.getMessage());
            throw new ApiException(422, ErrorCode.VIDEO_UNAVAILABLE,
                    "Không lấy được video từ link CapCut này. Hãy dùng link mẫu CapCut công khai.");
        }
    }

    private void pruneCache() {
        long cutoff = System.currentTimeMillis() - CACHE_MS;
        cache.entrySet().removeIf(e -> e.getValue().at() < cutoff);
        while (cache.size() >= CACHE_MAX) {
            String oldestKey = cache.entrySet().stream()
                    .min(Comparator.comparingLong(e -> e.getValue().at()))
                    .map(Map.Entry::getKey)
                    .orElse(null);
            if (oldestKey == null) {
                break;
            }
            cache.remove(oldestKey);
        }
    }

    public CapCutTemplate parseTemplateFromHtml(String html, String expectedId, String finalUrl) throws IOException {
        JsonNode found = findInScript(html, ROUTER_DATA_PATTERN, expectedId);
        if (found == null) {
            found = findInScript(html, SSR_DATA_PATTERN, expectedId);
        }
        if (found == null) {
            throw new ApiException(422, ErrorCode.NO_VIDEO_IN_POST,
                    "Link CapCut này không chứa video mẫu công khai để tải.");
        }

        String videoUrl = firstText(found, "videoUrl", "video_url", "contentUrl");
        if (videoUrl == null || !videoUrl.startsWith("https://")) {
            throw new ApiException(422, ErrorCode.NO_VIDEO_IN_POST,
                    "Không tìm thấy nguồn video sạch trong mẫu CapCut này.");
        }
        try {
            UrlSafety.validatePublicHttps(videoUrl, null);
        } catch (ApiException e) {
            throw new ApiException(422, ErrorCode.INVALID_URL,
                    "Không tìm thấy nguồn video hợp lệ trong mẫu CapCut này.");
        }

        String id = firstText(found, "templateId", "template_id");
        if (id == null) {
            id = expectedId;
        }
        String title = firstText(found, "title", "shortTitle", "short_title", "name");
        if (title == null || title.isBlank()) {
            title = "Video CapCut";
        }
        title = title.replaceAll("\\s+", " ").trim();
        if (title.length() > 120) {
            title = title.substring(0, 117) + "...";
        }

        String uploader = null;
        JsonNode author = found.get("author");
        if (author != null && author.isObject()) {
            uploader = firstText(author, "name", "nickName", "nick_name", "nickname");
        }
        if (uploader == null) {
            uploader = firstText(found, "authorName", "author_name");
        }

        String cover = firstText(found, "coverUrl", "cover_url", "thumbnailUrl");
        Integer width = intOrNull(found, "videoWidth", "video_width", "width");
        Integer height = intOrNull(found, "videoHeight", "video_height", "height");

        Double duration = null;
        Long tplDurMs = longOrNull(found, "templateDuration");
        if (tplDurMs != null && tplDurMs > 0) {
            duration = tplDurMs / 1000.0;
        } else {
            Long dur = longOrNull(found, "duration");
            if (dur != null && dur > 0) {
                duration = dur > 1000 ? dur / 1000.0 : dur.doubleValue();
            }
        }

        List<Integer> qualities = height != null && height >= 144
                ? List.of(normaliseHeight(height))
                : List.of();

        VideoInfo info = new VideoInfo(
                Platform.CAPCUT.id(),
                id,
                title,
                uploader,
                cover,
                duration,
                width,
                height,
                null,
                null,
                qualities,
                true,
                finalUrl);
        return new CapCutTemplate(info, videoUrl);
    }

    private JsonNode findInScript(String html, Pattern scriptPattern, String expectedId) throws IOException {
        Matcher m = scriptPattern.matcher(html);
        if (!m.find()) {
            return null;
        }
        String rawJson = m.group(1).trim();
        if (rawJson.isEmpty()) {
            return null;
        }
        JsonNode root = mapper.readTree(rawJson);
        JsonNode exact = expectedId != null ? findNode(root, expectedId, true) : null;
        return exact != null ? exact : findNode(root, null, false);
    }

    private JsonNode findNode(JsonNode node, String expectedId, boolean requireIdMatch) {
        if (node == null || node.isNull()) {
            return null;
        }
        if (node.isObject()) {
            String videoUrl = firstText(node, "videoUrl", "video_url");
            if (videoUrl != null && videoUrl.startsWith("http")) {
                String tid = firstText(node, "templateId", "template_id");
                if (!requireIdMatch || (expectedId != null && expectedId.equals(tid))) {
                    return node;
                }
            }
            Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
            while (fields.hasNext()) {
                JsonNode res = findNode(fields.next().getValue(), expectedId, requireIdMatch);
                if (res != null) {
                    return res;
                }
            }
        } else if (node.isArray()) {
            for (JsonNode child : node) {
                JsonNode res = findNode(child, expectedId, requireIdMatch);
                if (res != null) {
                    return res;
                }
            }
        }
        return null;
    }

    // ---------------------------------------------------------------- download stream

    private void downloadStream(String videoUrl, Path target, DownloadListener listener)
            throws IOException, InterruptedException {
        long maxBytes = UrlSafety.parseFilesizeBytes(props.maxFilesize(), DEFAULT_MAX_FILESIZE);
        HttpResponse<InputStream> res = UrlSafety.sendFollowingSafeRedirects(
                HTTP,
                URI.create(videoUrl),
                null,
                Duration.ofMinutes(5),
                Map.of(
                        "User-Agent", USER_AGENT,
                        "Referer", "https://www.capcut.com/"),
                5);

        try (InputStream in = res.body()) {
            if (res.statusCode() < 200 || res.statusCode() >= 300) {
                throw new YtDlpService.DownloadFailedException(
                        "Máy chủ CapCut từ chối tải video (HTTP " + res.statusCode() + "). Hãy thử lại.");
            }

            long total = res.headers().firstValueAsLong("content-length").orElse(-1L);
            if (total > maxBytes) {
                throw new YtDlpService.DownloadFailedException(ErrorTranslator.translate("max-filesize"));
            }

            long downloaded = 0L;
            long startNs = System.nanoTime();
            int lastPct = -1;

            try (OutputStream out = Files.newOutputStream(target)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (Thread.currentThread().isInterrupted()) {
                        throw new InterruptedException("cancelled");
                    }
                    downloaded += n;
                    if (downloaded > maxBytes) {
                        throw new YtDlpService.DownloadFailedException(ErrorTranslator.translate("max-filesize"));
                    }
                    out.write(buf, 0, n);
                    if (total > 0) {
                        int pct = Math.min(99, (int) ((downloaded * 100L) / total));
                        if (pct > lastPct) {
                            lastPct = pct;
                            double elapsedSec = Math.max(0.1, (System.nanoTime() - startNs) / 1_000_000_000.0);
                            double bps = downloaded / elapsedSec;
                            String speed = formatSpeed(bps);
                            String eta = bps > 0 ? formatEta((long) ((total - downloaded) / bps)) : null;
                            listener.onProgress(pct, speed, eta);
                        }
                    }
                }
            } catch (IOException | InterruptedException e) {
                Files.deleteIfExists(target);
                throw e;
            }
        }

        if (!Files.isRegularFile(target) || Files.size(target) == 0) {
            Files.deleteIfExists(target);
            throw new YtDlpService.DownloadFailedException("Tệp video tải về từ CapCut bị trống.");
        }
    }

    // ---------------------------------------------------------------- helpers

    public static String extractTemplateId(String url) {
        if (url == null) {
            return null;
        }
        Matcher m = TEMPLATE_ID_PATH.matcher(url);
        if (m.find()) {
            return m.group(1);
        }
        m = TEMPLATE_ID_QUERY.matcher(url);
        return m.find() ? m.group(1) : null;
    }

    private static String sanitizeFilename(String title) {
        String clean = (title == null ? "capcut-video" : title)
                .replaceAll("[<>:\"/\\\\|?*\\p{Cntrl}]", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (clean.isEmpty()) {
            return "capcut-video";
        }
        return clean.length() > 75 ? clean.substring(0, 75).trim() : clean;
    }

    private static int normaliseHeight(int h) {
        int[] steps = { 2160, 1440, 1080, 720, 480, 360, 240, 144 };
        for (int s : steps) {
            if (h >= s * 0.9) {
                return s;
            }
        }
        return 144;
    }

    private static String firstText(JsonNode node, String... fields) {
        for (String f : fields) {
            JsonNode v = node.get(f);
            if (v != null && v.isTextual() && !v.asText().isBlank()) {
                return v.asText();
            }
        }
        return null;
    }

    private static Integer intOrNull(JsonNode node, String... fields) {
        for (String f : fields) {
            JsonNode v = node.get(f);
            if (v != null && v.isNumber() && v.asInt() > 0) {
                return v.asInt();
            }
        }
        return null;
    }

    private static Long longOrNull(JsonNode node, String... fields) {
        for (String f : fields) {
            JsonNode v = node.get(f);
            if (v != null && v.isNumber() && v.asLong() > 0) {
                return v.asLong();
            }
        }
        return null;
    }

    private static String formatSpeed(double bps) {
        if (bps >= 1024 * 1024) {
            return String.format("%.1f MiB/s", bps / (1024 * 1024));
        }
        return String.format("%.0f KiB/s", Math.max(1, bps / 1024));
    }

    private static String formatEta(long seconds) {
        long s = Math.max(0, seconds);
        return String.format("%02d:%02d", s / 60, s % 60);
    }
}
