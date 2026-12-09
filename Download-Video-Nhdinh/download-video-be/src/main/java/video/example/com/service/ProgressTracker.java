package video.example.com.service;

import java.util.ArrayList;
import java.util.List;
import java.util.OptionalInt;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Folds yt-dlp's per-stream progress (video part, then audio part) into one overall percentage
 * that only ever goes up. 100 is kept for the moment the file is ready.
 */
final class ProgressTracker {

    private static final Pattern PERCENT = Pattern.compile("(\\d{1,3}(?:\\.\\d+)?)%");

    private int parts = 1;
    private final List<String> seenParts = new ArrayList<>();
    private int last = -1;
    private boolean allPartsDone;

    void setFormat(String formatId) {
        if (formatId == null || formatId.isBlank()) {
            return;
        }
        parts = Math.max(1, formatId.split("\\+").length);
    }

    /** Returns the new overall percentage when it moved forward, otherwise empty. */
    OptionalInt update(String partId, String percentText) {
        Double pct = parsePercent(percentText);
        if (pct == null) {
            return OptionalInt.empty();
        }
        String key = partId == null ? "" : partId;
        int idx = seenParts.indexOf(key);
        if (idx < 0) {
            seenParts.add(key);
            idx = seenParts.size() - 1;
        }
        idx = Math.min(idx, parts - 1);
        double clamped = Math.max(0, Math.min(100, pct));
        if (idx == parts - 1 && clamped >= 100) {
            allPartsDone = true;
        }
        int overall;
        if (parts == 2) {
            // Video track typically accounts for ~90%+ of bytes; weighting 90/10 avoids stalling at 50%.
            overall = idx == 0
                    ? (int) Math.floor(clamped * 0.90)
                    : (int) Math.floor(90.0 + clamped * 0.10);
        } else {
            overall = (int) Math.floor((idx * 100.0 + clamped) / parts);
        }
        overall = Math.min(overall, 99);
        if (overall > last) {
            last = overall;
            return OptionalInt.of(overall);
        }
        return OptionalInt.empty();
    }

    boolean allPartsDone() {
        return allPartsDone;
    }

    static Double parsePercent(String text) {
        if (text == null) {
            return null;
        }
        Matcher m = PERCENT.matcher(text);
        if (!m.find()) {
            return null;
        }
        try {
            return Double.parseDouble(m.group(1));
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
