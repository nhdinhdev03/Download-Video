package video.example.com.model;

import java.net.URI;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Platforms the downloader accepts, with the host names that identify their links.
 */
public enum Platform {
    FACEBOOK("facebook", "Facebook", List.of("facebook.com", "fb.watch", "fb.com")),
    INSTAGRAM("instagram", "Instagram", List.of("instagram.com", "instagr.am")),
    TIKTOK("tiktok", "TikTok", List.of("tiktok.com")),
    YOUTUBE("youtube", "YouTube", List.of("youtube.com", "youtu.be", "youtube-nocookie.com")),
    TWITTER("twitter", "X (Twitter)", List.of("twitter.com", "x.com"));

    public static final int MAX_URL_LENGTH = 2048;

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

    /** True when the link is http(s) and its host is one of this platform's hosts or a sub-domain of one. */
    public boolean matches(String url) {
        String host = hostOf(url);
        if (host == null) {
            return false;
        }
        return hosts.stream().anyMatch(h -> host.equals(h) || host.endsWith("." + h));
    }

    public static Optional<Platform> fromId(String id) {
        if (id == null) {
            return Optional.empty();
        }
        String key = id.trim().toLowerCase(Locale.ROOT);
        if (key.equals("x")) {
            return Optional.of(TWITTER);
        }
        return Arrays.stream(values()).filter(p -> p.id.equals(key)).findFirst();
    }

    public static Optional<Platform> detect(String url) {
        return Arrays.stream(values()).filter(p -> p.matches(url)).findFirst();
    }

    static String hostOf(String url) {
        if (url == null || url.isBlank() || url.length() > MAX_URL_LENGTH) {
            return null;
        }
        try {
            URI uri = new URI(url.trim());
            String scheme = uri.getScheme();
            if (scheme == null || !(scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"))) {
                return null;
            }
            String host = uri.getHost();
            return host == null ? null : host.toLowerCase(Locale.ROOT);
        } catch (Exception e) {
            return null;
        }
    }
}
