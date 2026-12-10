package video.example.com.controller;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Package-private request parsing helpers shared across REST controllers.
 */
final class ControllerSupport {

    private ControllerSupport() {
    }

    static String asString(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    static String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
