package video.example.com.controller;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.http.HttpServletRequest;
import video.example.com.service.AdminAuthService;
import video.example.com.service.AnalyticsService;

/**
 * Public privacy-safe analytics ingestion and admin-only authentication & analytics reporting APIs.
 */
@RestController
@RequestMapping("/api")
public class AnalyticsController {

    private final AnalyticsService analytics;
    private final AdminAuthService adminAuth;

    public AnalyticsController(AnalyticsService analytics, AdminAuthService adminAuth) {
        this.analytics = analytics;
        this.adminAuth = adminAuth;
    }

    // ---------------------------------------------------------------- public event ingestion

    @PostMapping("/analytics/events")
    public ResponseEntity<Map<String, Object>> recordEvent(
            @RequestBody(required = false) Map<String, Object> body,
            HttpServletRequest request) {
        analytics.checkPublicRateLimit(clientIp(request));
        if (body == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Thiếu dữ liệu sự kiện."));
        }
        boolean recorded = analytics.recordPublicEvent(
                str(body.get("eventId")),
                str(body.get("type")),
                str(body.get("visitorId")),
                str(body.get("clickId")),
                str(body.get("path")),
                str(body.get("platform")));
        return ResponseEntity.ok(Map.of("ok", true, "recorded", recorded));
    }

    // ---------------------------------------------------------------- admin authentication

    @PostMapping("/admin/auth/login")
    public Map<String, Object> login(
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest request) {
        String username = body == null ? null : body.get("username");
        String password = body == null ? null : body.get("password");
        AdminAuthService.AdminSession session = adminAuth.login(username, password, clientIp(request));
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("ok", true);
        res.put("username", session.username());
        res.put("role", session.role());
        res.put("token", session.token());
        res.put("expiresAt", session.expiresAt().toString());
        return res;
    }

    @GetMapping("/admin/auth/me")
    public Map<String, Object> me(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        AdminAuthService.AdminSession session = adminAuth.requireAdmin(authorization);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("authenticated", true);
        res.put("username", session.username());
        res.put("role", session.role());
        res.put("expiresAt", session.expiresAt().toString());
        return res;
    }

    @PostMapping("/admin/auth/logout")
    public Map<String, Object> logout(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        adminAuth.logout(authorization);
        return Map.of("ok", true);
    }

    // ---------------------------------------------------------------- admin analytics

    @GetMapping("/admin/analytics/summary")
    public Map<String, Object> summary(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(required = false, defaultValue = "7d") String preset,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(required = false, defaultValue = "all") String platform) {
        adminAuth.requireAdmin(authorization);
        return analytics.summarize(preset, from, to, platform);
    }

    private static String str(Object v) {
        return v == null ? null : String.valueOf(v);
    }

    private static String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
