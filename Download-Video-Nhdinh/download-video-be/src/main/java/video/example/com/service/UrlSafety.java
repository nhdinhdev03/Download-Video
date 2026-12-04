package video.example.com.service;

import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import video.example.com.model.ApiException;

/**
 * Shared URL validation, safe redirect handling, filesize parsing, and log redaction helpers.
 */
public final class UrlSafety {

    private static final Pattern SIZE_PATTERN = Pattern.compile("^\\s*(\\d+(?:\\.\\d+)?)\\s*([KMGTP])?B?\\s*$",
            Pattern.CASE_INSENSITIVE);

    private UrlSafety() {
    }

    /**
     * Validates that {@code rawUrl} is an HTTPS URL without embedded credentials, optionally matches
     * {@code allowedHosts}, and resolves only to public (non-loopback, non-private) IP addresses.
     */
    public static URI validatePublicHttps(String rawUrl, List<String> allowedHosts) {
        if (rawUrl == null || rawUrl.isBlank()) {
            throw new ApiException(400, "Liên kết không hợp lệ.");
        }
        URI uri;
        try {
            uri = URI.create(rawUrl.trim());
        } catch (Exception e) {
            throw new ApiException(400, "Liên kết không hợp lệ.");
        }
        if (!"https".equalsIgnoreCase(uri.getScheme())) {
            throw new ApiException(400, "Liên kết phải sử dụng giao thức HTTPS.");
        }
        if (uri.getRawUserInfo() != null) {
            throw new ApiException(400, "Liên kết không được chứa thông tin xác thực.");
        }
        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new ApiException(400, "Liên kết không hợp lệ.");
        }
        String normalizedHost = host.toLowerCase(Locale.ROOT);
        if (allowedHosts != null && !allowedHosts.isEmpty()) {
            boolean allowed = allowedHosts.stream()
                    .anyMatch(h -> normalizedHost.equals(h) || normalizedHost.endsWith("." + h));
            if (!allowed) {
                throw new ApiException(400, "Liên kết không thuộc nền tảng được hỗ trợ.");
            }
        }
        InetAddress[] addresses;
        try {
            addresses = InetAddress.getAllByName(normalizedHost);
        } catch (UnknownHostException e) {
            throw new ApiException(502, "Không thể kết nối tới máy chủ nguồn.");
        }
        if (addresses.length == 0) {
            throw new ApiException(502, "Không thể kết nối tới máy chủ nguồn.");
        }
        for (InetAddress addr : addresses) {
            if (isNonPublicAddress(addr)) {
                throw new ApiException(400, "Địa chỉ mạng không hợp lệ.");
            }
        }
        return uri;
    }

    private static boolean isNonPublicAddress(InetAddress addr) {
        if (addr.isAnyLocalAddress()
                || addr.isLoopbackAddress()
                || addr.isLinkLocalAddress()
                || addr.isSiteLocalAddress()
                || addr.isMulticastAddress()) {
            return true;
        }
        byte[] raw = addr.getAddress();
        if (raw.length == 4) {
            int b0 = raw[0] & 0xFF;
            int b1 = raw[1] & 0xFF;
            // 100.64.0.0/10 (CGNAT / shared address space) or 0.0.0.0/8
            if (b0 == 0 || (b0 == 100 && b1 >= 64 && b1 <= 127)) {
                return true;
            }
        } else if (raw.length == 16) {
            int b0 = raw[0] & 0xFF;
            // fc00::/7 (IPv6 Unique Local Address)
            if ((b0 & 0xFE) == 0xFC) {
                return true;
            }
        }
        return false;
    }

    /**
     * Executes a GET request and manually follows up to {@code maxRedirects} redirects while
     * re-validating every redirect target with {@link #validatePublicHttps(String, List)}.
     * Caller MUST close {@code response.body()}.
     */
    public static HttpResponse<InputStream> sendFollowingSafeRedirects(
            HttpClient client,
            URI initialUri,
            List<String> allowedHosts,
            Duration timeout,
            Map<String, String> headers,
            int maxRedirects) throws IOException, InterruptedException {

        URI current = validatePublicHttps(initialUri.toString(), allowedHosts);
        int limit = Math.max(0, maxRedirects);

        for (int hop = 0; hop <= limit; hop++) {
            HttpRequest.Builder builder = HttpRequest.newBuilder(current)
                    .timeout(timeout)
                    .GET();
            if (headers != null) {
                headers.forEach(builder::header);
            }
            HttpResponse<InputStream> res = client.send(builder.build(), HttpResponse.BodyHandlers.ofInputStream());
            int code = res.statusCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String location = res.headers().firstValue("location").orElse(null);
                closeQuietly(res.body());
                if (location == null || location.isBlank()) {
                    throw new ApiException(502, "Máy chủ nguồn trả về chuyển hướng không hợp lệ.");
                }
                if (hop == limit) {
                    throw new ApiException(502, "Liên kết chuyển hướng quá nhiều lần.");
                }
                URI next;
                try {
                    next = current.resolve(location.trim());
                } catch (Exception e) {
                    throw new ApiException(502, "Máy chủ nguồn trả về chuyển hướng không hợp lệ.");
                }
                current = validatePublicHttps(next.toString(), allowedHosts);
                continue;
            }
            return res;
        }
        throw new ApiException(502, "Liên kết chuyển hướng quá nhiều lần.");
    }

    /**
     * Parses filesize limits like {@code "2G"}, {@code "500M"}, {@code "1024K"}, or plain bytes.
     */
    public static long parseFilesizeBytes(String spec, long fallbackBytes) {
        if (spec == null || spec.isBlank()) {
            return fallbackBytes;
        }
        Matcher m = SIZE_PATTERN.matcher(spec);
        if (!m.matches()) {
            return fallbackBytes;
        }
        double value;
        try {
            value = Double.parseDouble(m.group(1));
        } catch (NumberFormatException e) {
            return fallbackBytes;
        }
        if (value <= 0) {
            return fallbackBytes;
        }
        String unit = m.group(2) == null ? "" : m.group(2).toUpperCase(Locale.ROOT);
        long multiplier = switch (unit) {
            case "K" -> 1024L;
            case "M" -> 1024L * 1024L;
            case "G" -> 1024L * 1024L * 1024L;
            case "T" -> 1024L * 1024L * 1024L * 1024L;
            default -> 1L;
        };
        double bytes = value * multiplier;
        if (!Double.isFinite(bytes) || bytes >= Long.MAX_VALUE) {
            return fallbackBytes;
        }
        return Math.max(1L, (long) bytes);
    }

    /**
     * Removes query parameters and fragments from a URL before writing it to server logs.
     */
    public static String redactForLog(String url) {
        if (url == null || url.isBlank()) {
            return "(empty)";
        }
        String trimmed = url.trim();
        try {
            URI uri = URI.create(trimmed);
            if (uri.getScheme() != null && uri.getHost() != null) {
                String path = uri.getRawPath() != null ? uri.getRawPath() : "";
                String suffix = uri.getRawQuery() != null ? "?<redacted>" : "";
                return uri.getScheme() + "://" + uri.getHost() + path + suffix;
            }
        } catch (Exception ignored) {
            // Fall back to string stripping
        }
        int q = trimmed.indexOf('?');
        int h = trimmed.indexOf('#');
        int cut = trimmed.length();
        if (q >= 0 && q < cut) {
            cut = q;
        }
        if (h >= 0 && h < cut) {
            cut = h;
        }
        return trimmed.substring(0, cut) + (q >= 0 && q == cut ? "?<redacted>" : "");
    }

    private static void closeQuietly(InputStream in) {
        if (in != null) {
            try {
                in.close();
            } catch (IOException ignored) {
                // ignore
            }
        }
    }
}
