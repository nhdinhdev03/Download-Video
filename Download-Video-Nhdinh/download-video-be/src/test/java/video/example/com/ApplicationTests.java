package video.example.com;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import video.example.com.model.Platform;
import video.example.com.model.Quality;
import video.example.com.service.CapCutService;
import video.example.com.service.CapCutWatermarkCleaner;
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
        assertEquals(Platform.CAPCUT, Platform.detect("https://www.capcut.com/tv2/ZSsgNg1gc/").orElseThrow());
        assertEquals(Platform.CAPCUT, Platform.detect("https://www.capcut.com/template-detail/7666341523335777552").orElseThrow());
        assertEquals("7666341523335777552", CapCutService.extractTemplateId(
                "https://www.capcut.com/template-detail/7666341523335777552?template_id=7666341523335777552"));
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
    void parsesVideoAndAudioCodecsFromFfmpegOutput() {
        assertEquals("h264", YtDlpService.parseVideoCodec(
                "  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p, 1280x720"));
        assertEquals("av1", YtDlpService.parseVideoCodec(
                "  Stream #0:0[0x1](und): Video: av1 (Main) (av01 / 0x31307661), yuv420p, 1920x1080"));
        assertEquals("hevc", YtDlpService.parseVideoCodec(
                "  Stream #0:0(und): Video: hevc (Main), yuv420p, 1080x1920"));
        assertEquals("aac", YtDlpService.parseAudioCodec(
                "  Stream #0:1[0x2](und): Audio: aac (HE-AAC) (mp4a / 0x6134706D), 44100 Hz, stereo"));
        assertEquals("opus", YtDlpService.parseAudioCodec(
                "  Stream #0:1(eng): Audio: opus, 48000 Hz, stereo"));
    }

    @Test
    void formatArgsPrioritizeMaxResolutionAndFpsAcrossAllPlatforms() {
        for (Platform p : Platform.values()) {
            String best = String.join(" ", ytDlpService.formatArgs(p, Quality.BEST));
            assertTrue(best.contains("bv*+ba/b"), "Expected full DASH selector for " + p + ": " + best);
            assertTrue(best.contains("res,fps,tbr,vcodec:h264"), "Expected res,fps,tbr priority for " + p + ": " + best);
        }

        String fb1080 = String.join(" ", ytDlpService.formatArgs(Platform.FACEBOOK, Quality.P1080));
        assertTrue(fb1080.contains("res:1080,fps,tbr"), "Expected 1080p max FPS sorting: " + fb1080);
        assertTrue(ytDlpService.h264Encoder() != null && !ytDlpService.h264Encoder().isBlank());
    }

    @Test
    void formatsWatermarkDelogoFilter() {
        var r = new CapCutWatermarkCleaner.WatermarkRegion(1040, 16, 224, 60, 0.0, 9.75);
        assertEquals("delogo=x=1040:y=16:w=224:h=60:enable='between(t,0.00,9.75)'", r.toDelogoFilter());
    }
}
