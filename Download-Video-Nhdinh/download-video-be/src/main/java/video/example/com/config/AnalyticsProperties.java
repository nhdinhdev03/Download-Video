package video.example.com.config;

import java.nio.file.Path;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Configuration for durable analytics storage and backend admin authentication.
 * Override admin credentials via environment variables (ADMIN_USERNAME, ADMIN_PASSWORD) in production.
 */
@ConfigurationProperties(prefix = "analytics")
public record AnalyticsProperties(
        @DefaultValue("./data/analytics") String dataDir,
        @DefaultValue("admin") String adminUsername,
        @DefaultValue("admin123") String adminPassword,
        @DefaultValue("12") int sessionTtlHours,
        @DefaultValue("120") int rateLimitPerMinute) {

    public Path resolvedDataDir() {
        String dir = (dataDir == null || dataDir.isBlank()) ? "./data/analytics" : dataDir.trim();
        return Path.of(dir).toAbsolutePath().normalize();
    }

    public int safeSessionTtlHours() {
        return Math.max(1, Math.min(sessionTtlHours, 168));
    }

    public int safeRateLimitPerMinute() {
        return Math.max(10, Math.min(rateLimitPerMinute, 1000));
    }
}
