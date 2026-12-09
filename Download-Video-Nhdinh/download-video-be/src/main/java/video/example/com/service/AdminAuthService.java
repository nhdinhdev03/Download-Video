package video.example.com.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Base64;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Service;

import video.example.com.config.AnalyticsProperties;
import video.example.com.model.ApiException;

/**
 * Backend admin session authentication with constant-time credential check,
 * per-IP login brute-force throttling, and role enforcement.
 */
@Service
public class AdminAuthService {

    public static final String ROLE_ADMIN = "ADMIN";
    private static final int MAX_LOGIN_FAILURES = 10;
    private static final long FAILURE_WINDOW_MS = 5 * 60 * 1000L;

    private final AnalyticsProperties props;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, AdminSession> sessions = new ConcurrentHashMap<>();
    private final Map<String, Deque<Long>> failedAttempts = new ConcurrentHashMap<>();

    public record AdminSession(String token, String username, String role, Instant expiresAt) {
    }

    public AdminAuthService(AnalyticsProperties props) {
        this.props = props;
    }

    public AdminSession login(String username, String password, String clientIp) {
        checkLoginThrottle(clientIp);
        if (username == null || password == null || username.isBlank() || password.isBlank()) {
            recordFailure(clientIp);
            throw new ApiException(400, "Hãy nhập tên đăng nhập và mật khẩu quản trị.");
        }

        boolean userOk = constantTimeEquals(username.trim(), props.adminUsername());
        boolean passOk = constantTimeEquals(password, props.adminPassword());
        if (!userOk || !passOk) {
            recordFailure(clientIp);
            throw new ApiException(401, "Tên đăng nhập hoặc mật khẩu quản trị không đúng.");
        }

        failedAttempts.remove(normalizeIp(clientIp));
        pruneExpiredSessions();
        return createSession(props.adminUsername(), ROLE_ADMIN);
    }

    public AdminSession requireAdmin(String authorizationHeader) {
        String token = extractBearerToken(authorizationHeader);
        if (token == null) {
            throw new ApiException(401, "Vui lòng đăng nhập tài khoản quản trị để xem thống kê.");
        }
        AdminSession session = sessions.get(token);
        if (session == null || session.expiresAt().isBefore(Instant.now())) {
            if (session != null) {
                sessions.remove(token);
            }
            throw new ApiException(401, "Phiên quản trị đã hết hạn. Vui lòng đăng nhập lại.");
        }
        if (!ROLE_ADMIN.equals(session.role())) {
            throw new ApiException(403, "Tài khoản này không có quyền truy cập trang thống kê quản trị.");
        }
        return session;
    }

    public void logout(String authorizationHeader) {
        String token = extractBearerToken(authorizationHeader);
        if (token != null) {
            sessions.remove(token);
        }
    }

    /** Exposed for tests verifying non-admin roles receive HTTP 403 Forbidden. */
    public AdminSession createSessionForRole(String username, String role) {
        return createSession(username, role);
    }

    private AdminSession createSession(String username, String role) {
        byte[] raw = new byte[32];
        random.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        Instant expiresAt = Instant.now().plus(Duration.ofHours(props.safeSessionTtlHours()));
        AdminSession session = new AdminSession(token, username, role, expiresAt);
        sessions.put(token, session);
        return session;
    }

    private void checkLoginThrottle(String clientIp) {
        String key = normalizeIp(clientIp);
        Deque<Long> q = failedAttempts.get(key);
        if (q == null) {
            return;
        }
        long cutoff = System.currentTimeMillis() - FAILURE_WINDOW_MS;
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst() < cutoff) {
                q.removeFirst();
            }
            if (q.size() >= MAX_LOGIN_FAILURES) {
                throw new ApiException(429, "Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.");
            }
        }
    }

    private void recordFailure(String clientIp) {
        String key = normalizeIp(clientIp);
        Deque<Long> q = failedAttempts.computeIfAbsent(key, k -> new ArrayDeque<>());
        long now = System.currentTimeMillis();
        long cutoff = now - FAILURE_WINDOW_MS;
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst() < cutoff) {
                q.removeFirst();
            }
            q.addLast(now);
        }
    }

    private void pruneExpiredSessions() {
        Instant now = Instant.now();
        sessions.entrySet().removeIf(e -> e.getValue().expiresAt().isBefore(now));
    }

    private static String extractBearerToken(String header) {
        if (header == null || header.isBlank()) {
            return null;
        }
        String trimmed = header.trim();
        if (trimmed.length() <= 7 || !trimmed.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return null;
        }
        String token = trimmed.substring(7).trim();
        return token.isEmpty() ? null : token;
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null) {
            return false;
        }
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private static String normalizeIp(String ip) {
        return (ip == null || ip.isBlank()) ? "unknown" : ip.trim();
    }
}
