package video.example.com.controller;

import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import video.example.com.config.DownloaderProperties;
import video.example.com.model.ApiException;
import video.example.com.model.Platform;
import video.example.com.service.DownloadJobService;
import video.example.com.service.UrlSafety;
import video.example.com.service.YtDlpService;

/**
 * Health, the platform list, and a small image proxy so preview thumbnails load even when the CDN
 * refuses cross-site requests (Instagram and Facebook do).
 */
@RestController
@RequestMapping("/api")
public class SystemController {

    private static final List<String> THUMB_HOSTS = List.of(
            "tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "tiktokcdn-in.com", "tiktokv.com",
            "ibyteimg.com", "ibytedtos.com", "muscdn.com", "byteimg.com", "byteoversea.com",
            "bytevcloudapi.com", "faceulv.com",
            "capcut.com", "capcutvod.com", "capcutstatic.com",
            "fbcdn.net", "fbsbx.com", "cdninstagram.com", "instagram.com",
            "ytimg.com", "ggpht.com", "googleusercontent.com", "youtube.com");
    private static final int MAX_THUMB_BYTES = 8 * 1024 * 1024;
    private static final HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();

    private final YtDlpService ytDlp;
    private final DownloadJobService jobs;
    private final DownloaderProperties props;

    public SystemController(YtDlpService ytDlp, DownloadJobService jobs, DownloaderProperties props) {
        this.ytDlp = ytDlp;
        this.jobs = jobs;
        this.props = props;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ok", ytDlp.isAvailable());
        m.put("ytDlp", ytDlp.version());
        m.put("ffmpeg", ytDlp.ffmpegAvailable());
        m.put("h264Encoder", ytDlp.h264Encoder());
        m.put("hevcEncoder", ytDlp.hevcEncoder());
        m.put("active", jobs.activeCount());
        m.put("queued", jobs.queuedCount());
        m.put("maxConcurrent", props.safeMaxConcurrent());
        return m;
    }

    @GetMapping("/platforms")
    public List<Map<String, Object>> platforms() {
        return Arrays.stream(Platform.values())
                .map(p -> Map.<String, Object>of("id", p.id(), "name", p.displayName(), "hosts", p.hosts()))
                .toList();
    }

    @GetMapping("/thumbnail")
    public ResponseEntity<byte[]> thumbnail(@RequestParam String url) {
        URI uri = UrlSafety.validatePublicHttps(url, THUMB_HOSTS);
        try {
            HttpResponse<InputStream> res = UrlSafety.sendFollowingSafeRedirects(
                    HTTP,
                    uri,
                    THUMB_HOSTS,
                    Duration.ofSeconds(10),
                    Map.of(
                            "User-Agent",
                            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
                            "Accept", "image/avif,image/webp,image/*,*/*;q=0.8"),
                    4);
            String type = res.headers().firstValue("content-type").orElse("");
            try (InputStream in = res.body()) {
                if (res.statusCode() != 200 || !type.startsWith("image/")) {
                    throw new ApiException(502, "Không lấy được ảnh xem trước.");
                }
                byte[] bytes = in.readNBytes(MAX_THUMB_BYTES + 1);
                if (bytes.length > MAX_THUMB_BYTES) {
                    throw new ApiException(502, "Ảnh xem trước quá lớn.");
                }
                return ResponseEntity.ok()
                        .contentType(MediaType.parseMediaType(type))
                        .cacheControl(CacheControl.maxAge(Duration.ofHours(6)).cachePublic())
                        .body(bytes);
            }
        } catch (ApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(503, "Máy chủ đang dừng.");
        } catch (Exception e) {
            throw new ApiException(502, "Không lấy được ảnh xem trước.");
        }
    }
}
