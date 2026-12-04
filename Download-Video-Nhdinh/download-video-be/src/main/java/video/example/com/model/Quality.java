package video.example.com.model;

import java.util.Locale;

/**
 * Output the user asked for. BEST keeps the highest resolution, the P* values cap the height,
 * AUDIO extracts an MP3 (or the original audio track when ffmpeg is missing).
 */
public enum Quality {
    BEST(0), P4320(4320), P2160(2160), P1440(1440), P1080(1080), P720(720), P480(480), P360(360), P240(240), P144(144), AUDIO(-1);

    private final int height;

    Quality(int height) {
        this.height = height;
    }

    public int height() {
        return height;
    }

    public boolean isAudio() {
        return this == AUDIO;
    }

    public static Quality parse(String value) {
        if (value == null || value.isBlank()) {
            return BEST;
        }
        String v = value.trim().toLowerCase(Locale.ROOT);
        switch (v) {
            case "best":
                return BEST;
            case "8k":
                return P4320;
            case "4k":
                return P2160;
            case "2k":
                return P1440;
            case "audio":
            case "mp3":
                return AUDIO;
            default:
                String digits = v.endsWith("p") ? v.substring(0, v.length() - 1) : v;
                for (Quality q : values()) {
                    if (q.height > 0 && String.valueOf(q.height).equals(digits)) {
                        return q;
                    }
                }
                throw new ApiException(400, "Chất lượng \"" + value + "\" không hợp lệ.");
        }
    }
}
