package video.example.com.model;

import java.net.URI;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

/**
 * Platforms the downloader accepts, with the host names that identify their links.
 */
public enum Platform {
    FACEBOOK("facebook", "Facebook", List.of("facebook.com", "fb.watch", "fb.com")),
    INSTAGRAM("instagram", "Instagram", List.of("instagram.com", "instagr.am")),
    TIKTOK("tiktok", "TikTok", List.of("tiktok.com")),
    CAPCUT("capcut", "CapCut", List.of("capcut.com")),
    YOUTUBE("youtube", "YouTube", List.of("youtube.com", "youtu.be"));

    public static final int MAX_URL_LENGTH = 2048;

    private static final Set<String> YOUTUBE_EXACT_HOSTS = Set.of(
            "youtube.com",
            "www.youtube.com",
            "m.youtube.com",
            "music.youtube.com",
            "youtu.be");

    private final String id;
    private final String displayName;
    private final List<String> hosts;

    Platform(String id, String displayName, List<String> hosts) {
        this.id = id;
        this.displayName = displayName;
        this.hosts = hosts;
    }

    public String id() {
        return id;
    }

    public String displayName() {
        return displayName;
    }

    public List<String> hosts() {
        return hosts;
    }

    /** True when the link is http(s) and its host is one of this platform's allowed hosts. */
    public boolean matches(String url) {
        String host = hostOf(url);
        if (host == null) {
            return false;
        }
        if (this == YOUTUBE) {
            return YOUTUBE_EXACT_HOSTS.contains(host);
        }
        return hosts.stream().anyMatch(h -> host.equals(h) || host.endsWith("." + h));
    }

    /**
     * Strict validation that a YouTube URL points to a concrete video (watch?v=, shorts/, embed/,
     * live/, or youtu.be/<id>) rather than the homepage or an arbitrary path.
     */
    public static boolean isValidYouTubeVideoUrl(String url) {
        if (!YOUTUBE.matches(url)) {
            return false;
        }
        try {
            URI uri = new URI(url.trim());
            if (uri.getRawUserInfo() != null) {
                return false;
            }
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
            String path = uri.getPath() == null ? "" : uri.getPath();

            if ("youtu.be".equals(host)) {
                String id = stripLeadingSlashes(path).split("/")[0].trim();
                return !id.isEmpty();
            }

            if (path.equals("/watch") || path.equals("/watch/")) {
                String query = uri.getRawQuery();
                if (query == null || query.isBlank()) {
                    return false;
                }
                for (String pair : query.split("&")) {
                    int eq = pair.indexOf('=');
                    if (eq > 0 && "v".equals(pair.substring(0, eq))) {
                        return !pair.substring(eq + 1).isBlank();
                    }
                }
                return false;
            }

            for (String prefix : List.of("/shorts/", "/embed/", "/live/")) {
                if (path.startsWith(prefix)) {
                    String rest = stripLeadingSlashes(path.substring(prefix.length())).split("/")[0].trim();
                    return !rest.isEmpty();
                }
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    private static String stripLeadingSlashes(String value) {
        int i = 0;
        while (i < value.length() && value.charAt(i) == '/') {
            i++;
        }
        return value.substring(i);
    }

    public static Optional<Platform> fromId(String id) {
        if (id == null) {
            return Optional.empty();
        }
        String key = id.trim().toLowerCase(Locale.ROOT);
        return Arrays.stream(values()).filter(p -> p.id.equals(key)).findFirst();
    }

    public static Optional<Platform> detect(String url) {
        return Arrays.stream(values()).filter(p -> p.matches(url)).findFirst();
    }

    static String hostOf(String url) {
        if (url == null || url.isBlank() || url.length() > MAX_URL_LENGTH) {
            return null;
        }
        String trimmed = url.trim();
        for (int i = 0; i < trimmed.length(); i++) {
            if (Character.isISOControl(trimmed.charAt(i))) {
                return null;
            }
        }
        try {
            URI uri = new URI(trimmed);
            String scheme = uri.getScheme();
            if (scheme == null || !(scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"))) {
                return null;
            }
            if (uri.getRawUserInfo() != null) {
                return null;
            }
            String host = uri.getHost();
            return host == null ? null : host.toLowerCase(Locale.ROOT);
        } catch (Exception e) {
            return null;
        }
    }
}
