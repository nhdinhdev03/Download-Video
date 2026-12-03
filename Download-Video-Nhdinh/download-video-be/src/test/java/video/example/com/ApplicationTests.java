package video.example.com;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import video.example.com.model.Platform;
import video.example.com.model.Quality;
import video.example.com.service.YtDlpService;

@SpringBootTest(classes = Application.class)
class ApplicationTests {

    @Autowired
    private YtDlpService ytDlpService;

    @Test
    void contextLoads() {
    }

    @Test
    void detectsSupportedPlatforms() {
        assertEquals(Platform.TIKTOK, Platform.detect("https://www.tiktok.com/@u/video/123").orElseThrow());
        assertEquals(Platform.TIKTOK, Platform.detect("https://vt.tiktok.com/ZS123/").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://www.facebook.com/watch?v=123").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://www.facebook.com/share/r/abc123/").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://www.facebook.com/share/v/1FERcpgDrc/").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://fb.watch/abc123/").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://m.facebook.com/reel/123").orElseThrow());
        assertEquals(Platform.INSTAGRAM, Platform.detect("https://www.instagram.com/reel/Cx123/").orElseThrow());
        assertEquals(Platform.INSTAGRAM, Platform.detect("https://www.instagram.com/reels/Cx123/").orElseThrow());
        assertEquals(Platform.INSTAGRAM, Platform.detect("https://www.instagram.com/p/Cx123/").orElseThrow());
        assertEquals(Platform.INSTAGRAM, Platform.detect("https://instagr.am/p/Cx123/").orElseThrow());
        assertTrue(Platform.detect("https://example.com/video").isEmpty());
    }

    @Test
    void parsesQualityValues() {
        assertEquals(Quality.BEST, Quality.parse("best"));
        assertEquals(Quality.BEST, Quality.parse(""));
        assertEquals(Quality.P1080, Quality.parse("1080p"));
        assertEquals(Quality.P720, Quality.parse("720"));
        assertEquals(Quality.AUDIO, Quality.parse("mp3"));
        assertEquals(Quality.AUDIO, Quality.parse("audio"));
    }

    @Test
    void parsesVideoCodecFromFfmpegOutput() {
        assertEquals("h264", YtDlpService.parseVideoCodec(
                "  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p, 1280x720"));
        assertEquals("av1", YtDlpService.parseVideoCodec(
                "  Stream #0:0[0x1](und): Video: av1 (Main) (av01 / 0x31307661), yuv420p, 1920x1080"));
        assertEquals("hevc", YtDlpService.parseVideoCodec(
                "  Stream #0:0(und): Video: hevc (Main), yuv420p, 1080x1920"));
    }

    @Test
    void facebookBestFormatPrefersH264AndProgressiveHd() {
        List<String> args = ytDlpService.formatArgs(Platform.FACEBOOK, Quality.BEST);
        String joined = String.join(" ", args);
        assertTrue(joined.contains("avc1"), "Expected H.264 (avc1) preference: " + joined);
        assertTrue(joined.contains("hd/sd"), "Expected Facebook hd/sd progressive fallback: " + joined);
    }
}
