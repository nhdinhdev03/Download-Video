package video.example.com;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

import video.example.com.model.Platform;
import video.example.com.model.Quality;

@SpringBootTest(classes = Application.class)
class ApplicationTests {

    @Test
    void contextLoads() {
    }

    @Test
    void detectsSupportedPlatforms() {
        assertEquals(Platform.TIKTOK, Platform.detect("https://www.tiktok.com/@u/video/123").orElseThrow());
        assertEquals(Platform.TIKTOK, Platform.detect("https://vt.tiktok.com/ZS123/").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://www.facebook.com/watch?v=123").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://www.facebook.com/share/r/abc123/").orElseThrow());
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
}
