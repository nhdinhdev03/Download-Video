package video.example.com.config;

import java.util.Locale;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties(prefix = "ai.assistant")
public record AiAssistantProperties(
        @DefaultValue("true") boolean enabled,
        @DefaultValue("gemini") String provider,
        @DefaultValue("") String apiKey,
        @DefaultValue("") String baseUrl,
        @DefaultValue("gemini-2.5-flash") String model,
        @DefaultValue("12") int timeoutSeconds,
        @DefaultValue("20") int rateLimitPerMinute,
        @DefaultValue("500") int maxQuestionLength,
        @DefaultValue("6") int maxHistoryTurns) {

    public boolean isConfigured() {
        return enabled && apiKey != null && !apiKey.isBlank();
    }

    public String normalizedProvider() {
        if (provider == null || provider.isBlank()) {
            return "gemini";
        }
        return provider.trim().toLowerCase(Locale.ROOT);
    }

    public int safeTimeoutSeconds() {
        return Math.max(2, Math.min(timeoutSeconds, 30));
    }

    public int safeRateLimitPerMinute() {
        return Math.max(1, Math.min(rateLimitPerMinute, 120));
    }

    public int safeMaxQuestionLength() {
        return Math.max(80, Math.min(maxQuestionLength, 1000));
    }

    public int safeMaxHistoryTurns() {
        return Math.max(0, Math.min(maxHistoryTurns, 10));
    }
}
