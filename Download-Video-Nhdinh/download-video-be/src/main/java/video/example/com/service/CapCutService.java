package video.example.com.service;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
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

import video.example.com.model.ApiException;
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

    private static final HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(12))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    private final ObjectMapper mapper;
    private final YtDlpService ytDlpService;
    private final CapCutWatermarkCleaner watermarkCleaner;
    private final Map<String, CachedTemplate> cache = new ConcurrentHashMap<>();

    private record CapCutTemplate(VideoInfo info, String videoUrl) {
    }

    private record CachedTemplate(CapCutTemplate template, long at) {
    }

    public CapCutService(ObjectMapper mapper, YtDlpService ytDlpService, CapCutWatermarkCleaner watermarkCleaner) {
        this.mapper = mapper;
        this.ytDlpService = ytDlpService;
        this.watermarkCleaner = watermarkCleaner;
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
            List<CapCutWatermarkCleaner.WatermarkRegion> regions = watermarkCleaner.detect(rawFile);
            if (!regions.isEmpty()) {
                String delogoFilter = regions.stream()
                        .map(CapCutWatermarkCleaner.WatermarkRegion::toDelogoFilter)
                        .collect(Collectors.joining(","));
                return ytDlpService.transcodeToH264(rawFile, delogoFilter, listener, processSink);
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
            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(20))
                    .header("User-Agent", USER_AGENT)
                    .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
                    .header("Accept-Language", "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7")
                    .GET()
                    .build();
            HttpResponse<String> res = HTTP.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (res.statusCode() != 200 || res.body() == null || res.body().isBlank()) {
                throw new ApiException(422, "Không mở được liên kết CapCut này. Hãy kiểm tra lại link mẫu.");
            }
            String finalUrl = res.uri() != null ? res.uri().toString() : url;
            String expectedId = extractTemplateId(finalUrl);
            CapCutTemplate tpl = parseTemplateFromHtml(res.body(), expectedId, finalUrl);
            if (cache.size() > CACHE_MAX) {
                cache.clear();
            }
            cache.put(url, new CachedTemplate(tpl, System.currentTimeMillis()));
            return tpl;
        } catch (ApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(503, "Máy chủ đang dừng. Hãy thử lại sau.");
        } catch (Exception e) {
            log.warn("CapCut probe failed for {}: {}", url, e.getMessage());
            throw new ApiException(422, "Không lấy được video từ link CapCut này. Hãy dùng link mẫu CapCut công khai.");
        }
    }

    CapCutTemplate parseTemplateFromHtml(String html, String expectedId, String finalUrl) throws IOException {
        JsonNode found = findInScript(html, ROUTER_DATA_PATTERN, expectedId);
        if (found == null) {
            found = findInScript(html, SSR_DATA_PATTERN, expectedId);
        }
        if (found == null) {
            throw new ApiException(422, "Link CapCut này không chứa video mẫu công khai để tải.");
        }

        String videoUrl = firstText(found, "videoUrl", "video_url", "contentUrl");
        if (videoUrl == null || !videoUrl.startsWith("http")) {
            throw new ApiException(422, "Không tìm thấy nguồn video sạch trong mẫu CapCut này.");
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
        Long durMs = longOrNull(found, "templateDuration", "duration");
        if (durMs != null && durMs > 0) {
            duration = durMs > 1000 ? durMs / 1000.0 : durMs.doubleValue();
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
        HttpRequest req = HttpRequest.newBuilder(URI.create(videoUrl))
                .timeout(Duration.ofMinutes(5))
                .header("User-Agent", USER_AGENT)
                .header("Referer", "https://www.capcut.com/")
                .GET()
                .build();
        HttpResponse<InputStream> res = HTTP.send(req, HttpResponse.BodyHandlers.ofInputStream());
        if (res.statusCode() < 200 || res.statusCode() >= 300) {
            throw new YtDlpService.DownloadFailedException(
                    "Máy chủ CapCut từ chối tải video (HTTP " + res.statusCode() + "). Hãy thử lại.");
        }

        long total = res.headers().firstValueAsLong("content-length").orElse(-1L);
        long downloaded = 0L;
        long startNs = System.nanoTime();
        int lastPct = -1;

        try (InputStream in = res.body(); OutputStream out = Files.newOutputStream(target)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) != -1) {
                if (Thread.currentThread().isInterrupted()) {
                    throw new InterruptedException("cancelled");
                }
                out.write(buf, 0, n);
                downloaded += n;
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
