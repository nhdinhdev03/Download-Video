package video.example.com.service;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.JsonNode;

import video.example.com.config.DownloaderProperties;

/**
 * Short-lived extractor output for the exact public YouTube URL just previewed.
 * Signed media URLs stay in server memory and are never returned by the API.
 */
@Component
final class YouTubePreviewCache {
    static final long TTL_MS = 120_000L;
    static final int MAX_ENTRIES = 16;
    static final int MAX_BYTES = 512 * 1024;
    private final boolean enabled;
    private final Map<String, Entry> entries = new LinkedHashMap<>();

    private record Entry(byte[] json, long expiresAt) {}

    YouTubePreviewCache(DownloaderProperties props) {
        enabled = props.cookiesFile().isBlank() && props.cookiesFromBrowser().isBlank();
    }

    synchronized void put(String url, JsonNode info, String json, long now) {
        entries.remove(url);
        if (!enabled || json.length() > MAX_BYTES
                || !"Youtube".equals(info.path("extractor_key").asText())
                || !"video".equals(info.path("_type").asText())
                || !"public".equals(info.path("availability").asText())
                || info.path("is_live").asBoolean() || info.path("formats").isEmpty()) {
            return;
        }
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_BYTES) return;
        if (entries.size() >= MAX_ENTRIES) {
            entries.remove(entries.keySet().iterator().next());
        }
        entries.put(url, new Entry(bytes, now + TTL_MS));
    }

    synchronized byte[] get(String url, long now) {
        Entry entry = entries.get(url);
        if (entry == null) return null;
        if (now < entry.expiresAt()) return entry.json();
        entries.remove(url);
        return null;
    }

    synchronized void invalidate(String url, byte[] json) {
        Entry entry = entries.get(url);
        if (entry != null && entry.json() == json) entries.remove(url);
    }

    @Scheduled(fixedDelay = 60_000)
    synchronized void evictExpired() {
        long now = System.currentTimeMillis();
        entries.values().removeIf(entry -> entry.expiresAt() <= now);
    }
}
