package video.example.com.model;

import java.util.Set;

/**
 * Standardized, client-safe error codes verified by the backend so the UI and AI support assistant
 * can deliver accurate, non-speculative troubleshooting without exposing raw logs or stack traces.
 */
public final class ErrorCode {

    public static final String INVALID_URL = "INVALID_URL";
    public static final String UNSUPPORTED_PLATFORM = "UNSUPPORTED_PLATFORM";
    public static final String VIDEO_PRIVATE = "VIDEO_PRIVATE";
    public static final String VIDEO_UNAVAILABLE = "VIDEO_UNAVAILABLE";
    public static final String DRM_OR_PAID = "DRM_OR_PAID";
    public static final String AGE_RESTRICTED = "AGE_RESTRICTED";
    public static final String LIVE_UNSUPPORTED = "LIVE_UNSUPPORTED";
    public static final String GEO_RESTRICTED = "GEO_RESTRICTED";
    public static final String AUTH_REQUIRED = "AUTH_REQUIRED";
    public static final String RATE_LIMITED = "RATE_LIMITED";
    public static final String NO_VIDEO_IN_POST = "NO_VIDEO_IN_POST";
    public static final String QUALITY_UNAVAILABLE = "QUALITY_UNAVAILABLE";
    public static final String FILESIZE_EXCEEDED = "FILESIZE_EXCEEDED";
    public static final String TIMEOUT = "TIMEOUT";
    public static final String SERVER_BUSY = "SERVER_BUSY";
    public static final String FFMPEG_MISSING = "FFMPEG_MISSING";
    public static final String YTDLP_MISSING = "YTDLP_MISSING";
    public static final String NETWORK_ERROR = "NETWORK_ERROR";
    public static final String PROCESSING_FAILED = "PROCESSING_FAILED";

    public static final Set<String> KNOWN_CODES = Set.of(
            INVALID_URL,
            UNSUPPORTED_PLATFORM,
            VIDEO_PRIVATE,
            VIDEO_UNAVAILABLE,
            DRM_OR_PAID,
            AGE_RESTRICTED,
            LIVE_UNSUPPORTED,
            GEO_RESTRICTED,
            AUTH_REQUIRED,
            RATE_LIMITED,
            NO_VIDEO_IN_POST,
            QUALITY_UNAVAILABLE,
            FILESIZE_EXCEEDED,
            TIMEOUT,
            SERVER_BUSY,
            FFMPEG_MISSING,
            YTDLP_MISSING,
            NETWORK_ERROR,
            PROCESSING_FAILED);

    private ErrorCode() {
    }

    public static String normalize(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String upper = raw.trim().toUpperCase(java.util.Locale.ROOT);
        return KNOWN_CODES.contains(upper) ? upper : null;
    }
}
