package video.example.com.controller;

import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import jakarta.servlet.http.HttpServletResponse;
import video.example.com.model.ApiException;
import video.example.com.model.ErrorCode;
import video.example.com.model.Platform;
import video.example.com.model.Quality;
import video.example.com.model.VideoInfo;
import video.example.com.service.YtDlpService;

/**
 * Dedicated YouTube endpoints (/api/youtube/preview and /api/youtube/download/stream) kept
 * separate from other platforms so existing TikTok/Facebook/Instagram/CapCut behavior stays intact.
 */
@RestController
@RequestMapping("/api/youtube")
public class YouTubeController {

    private final YtDlpService ytDlp;
    private final VideoController videoController;

    public YouTubeController(YtDlpService ytDlp, VideoController videoController) {
        this.ytDlp = ytDlp;
        this.videoController = videoController;
    }

    @PostMapping("/preview")
    public VideoInfo preview(@RequestBody(required = false) Map<String, String> body) {
        String rawUrl = body == null ? null : body.get("url");
        String clean = validateYouTubeUrl(rawUrl);
        return ytDlp.probe(Platform.YOUTUBE, clean);
    }

    @GetMapping(value = "/download/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(
            @RequestParam(required = false) String url,
            @RequestParam(required = false, defaultValue = "best") String quality,
            @RequestParam(required = false, defaultValue = "compatible") String compat,
            @RequestParam(required = false) String clickId,
            HttpServletResponse response) {
        return videoController.openDownloadStream(
                () -> {
                    String clean = validateYouTubeUrl(url);
                    Quality q = Quality.parse(quality);
                    boolean originalCodec = "original".equalsIgnoreCase(compat == null ? "" : compat.trim());
                    return new VideoController.DownloadTarget(Platform.YOUTUBE, clean, q, originalCodec, clickId);
                },
                Platform.YOUTUBE,
                clickId,
                response);
    }

    static String validateYouTubeUrl(String rawUrl) {
        String clean = VideoController.cleanUrl(rawUrl);
        if (!Platform.YOUTUBE.matches(clean)) {
            Platform other = Platform.detect(clean).orElse(null);
            if (other != null) {
                throw new ApiException(400, ErrorCode.UNSUPPORTED_PLATFORM,
                        "Đây là link " + other.displayName() + ", không phải YouTube. "
                                + "Hãy mở trang tải " + other.displayName() + ".");
            }
            throw new ApiException(400, ErrorCode.UNSUPPORTED_PLATFORM,
                    "Chỉ hỗ trợ liên kết từ youtube.com, www.youtube.com, m.youtube.com hoặc youtu.be.");
        }
        if (!Platform.isValidYouTubeVideoUrl(clean)) {
            throw new ApiException(400, ErrorCode.INVALID_URL,
                    "Liên kết YouTube chưa trỏ tới một video cụ thể. Hãy dán link /watch?v=..., /shorts/... hoặc youtu.be/...");
        }
        return clean;
    }
}
