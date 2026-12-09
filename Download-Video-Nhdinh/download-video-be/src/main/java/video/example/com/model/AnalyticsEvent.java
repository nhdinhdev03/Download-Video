package video.example.com.model;

/**
 * Privacy-safe analytics event stored in the append-only journal.
 * Never holds video URLs, cookies, passwords, or auth tokens.
 */
public record AnalyticsEvent(
        String eventId,
        long timestamp,
        String type,
        String visitorId,
        String clickId,
        String path,
        String platform) {
}
