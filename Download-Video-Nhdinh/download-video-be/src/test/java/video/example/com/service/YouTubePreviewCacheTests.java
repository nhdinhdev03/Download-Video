package video.example.com.service;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import video.example.com.config.DownloaderProperties;

class YouTubePreviewCacheTests {
    private static final String URL = "https://youtu.be/jNQXAC9IVRw";
    private final YouTubePreviewCache cache = new YouTubePreviewCache(settings("", ""));
    private final ObjectNode video = new ObjectMapper().createObjectNode()
            .put("_type", "video").put("availability", "public").put("extractor_key", "Youtube")
            .put("title", "Bản thử").put("is_live", false);

    YouTubePreviewCacheTests() {
        video.putArray("formats").addObject().put("format_id", "18");
    }

    private static DownloaderProperties settings(String cookiesFile, String browser) {
        return new DownloaderProperties("yt-dlp", "", cookiesFile, browser, "", "", 4, 30, 900, 60, "2G");
    }

    @Test
    void reusesOnlyTheExactSourceUntilExpiry() {
        String json = video.toString();
        cache.put(URL, video, json, 100);
        assertNull(cache.get(URL + "?other=1", 101));
        assertArrayEquals(json.getBytes(StandardCharsets.UTF_8), cache.get(URL, 101));
        assertNotNull(cache.get(URL, 99 + YouTubePreviewCache.TTL_MS));
        assertNull(cache.get(URL, 100 + YouTubePreviewCache.TTL_MS));
    }

    @Test
    void rejectsNonPublicLivePlaylistAndAuthenticatedPreviews() {
        for (ObjectNode excluded : new ObjectNode[] {
                video.deepCopy().put("availability", "private"),
                video.deepCopy().put("availability", "unlisted"),
                video.deepCopy().put("_type", "playlist"),
                video.deepCopy().put("is_live", true),
                video.deepCopy().put("extractor_key", "Generic") }) {
            cache.put(URL, excluded, excluded.toString(), 10);
            assertNull(cache.get(URL, 11));
        }
        for (DownloaderProperties props : new DownloaderProperties[] {
                settings("cookies.txt", ""), settings("", "chrome") }) {
            var authenticated = new YouTubePreviewCache(props);
            authenticated.put(URL, video, video.toString(), 10);
            assertNull(authenticated.get(URL, 11));
        }
    }

    @Test
    void boundsMemoryAndEvictsOldestFirst() {
        cache.put(URL, video, "x".repeat(YouTubePreviewCache.MAX_BYTES + 1), 0);
        assertNull(cache.get(URL, 0));
        for (int i = 0; i <= YouTubePreviewCache.MAX_ENTRIES; i++) {
            cache.put(URL + i, video, video.toString(), i);
        }
        assertNull(cache.get(URL + 0, 100));
        assertNotNull(cache.get(URL + 1, 100));
    }

    @Test
    void failureOnlyInvalidatesTheAttemptedPreview() {
        cache.put(URL, video, video.toString(), 0);
        byte[] original = cache.get(URL, 1);
        cache.put(URL, video, video.toString(), 2);
        cache.invalidate(URL, original);
        assertNotNull(cache.get(URL, 3));
        cache.invalidate(URL, cache.get(URL, 4));
        assertNull(cache.get(URL, 5));
    }
}
