package video.example.com.service;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.annotation.PostConstruct;
import video.example.com.config.AnalyticsProperties;
import video.example.com.model.AnalyticsEvent;
import video.example.com.model.ApiException;
import video.example.com.model.Platform;

/**
 * Durable append-only NDJSON analytics storage and real-time aggregator.
 * <ul>
 * <li>Public endpoint may ONLY write {@code page_view} and {@code download_click}.</li>
 * <li>Terminal outcomes ({@code file_ready}, {@code download_failed}) are recorded exclusively by
 * backend download workers linked by {@code clickId}.</li>
 * <li>Synchronized eventId/clickId deduplication guarantees concurrent duplicates count once.</li>
 * <li>All reporting periods and chart buckets use {@code Asia/Ho_Chi_Minh}.</li>
 * </ul>
 */
@Service
public class AnalyticsService {

    private static final Logger log = LoggerFactory.getLogger(AnalyticsService.class);

    public static final ZoneId REPORT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final String TYPE_PAGE_VIEW = "page_view";
    public static final String TYPE_DOWNLOAD_CLICK = "download_click";
    public static final String TYPE_FILE_READY = "file_ready";
    public static final String TYPE_DOWNLOAD_FAILED = "download_failed";

    private static final Set<String> PUBLIC_ALLOWED_TYPES = Set.of(TYPE_PAGE_VIEW, TYPE_DOWNLOAD_CLICK);
    private static final Pattern SAFE_ID_PATTERN = Pattern.compile("^[a-zA-Z0-9._:-]{4,120}$");
    private static final Pattern SAFE_PATH_PATTERN = Pattern.compile("^/[a-zA-Z0-9/_-]{0,120}$");
    private static final DateTimeFormatter DAY_LABEL_FMT = DateTimeFormatter.ofPattern("dd/MM");
    private static final long RATE_WINDOW_MS = 60_000L;

    private final AnalyticsProperties props;
    private final ObjectMapper mapper;
    private final Object storeLock = new Object();

    private final List<AnalyticsEvent> events = new ArrayList<>();
    private final Set<String> seenEventIds = new HashSet<>();
    private final Set<String> seenClickIds = new HashSet<>();
    private final Map<String, String> outcomeByClickId = new HashMap<>();
    private final Map<String, Deque<Long>> rateBuckets = new ConcurrentHashMap<>();

    private Path eventsFile;
    private Path metaFile;
    private volatile long recordingStartedAt;

    public AnalyticsService(AnalyticsProperties props, ObjectMapper mapper) {
        this.props = props;
        this.mapper = mapper;
    }

    @PostConstruct
    void init() {
        synchronized (storeLock) {
            try {
                Path dir = props.resolvedDataDir();
                Files.createDirectories(dir);
                eventsFile = dir.resolve("analytics-events.ndjson");
                metaFile = dir.resolve("analytics-meta.json");

                loadOrCreateMeta();
                loadExistingEvents();
                log.info("Analytics store ready at {} ({} events loaded)", eventsFile, events.size());
            } catch (IOException e) {
                log.error("Could not initialize analytics storage directory; running in memory fallback", e);
                if (recordingStartedAt <= 0L) {
                    recordingStartedAt = System.currentTimeMillis();
                }
            }
        }
    }

    private void loadOrCreateMeta() throws IOException {
        if (Files.isRegularFile(metaFile)) {
            try {
                JsonNode node = mapper.readTree(Files.readString(metaFile, StandardCharsets.UTF_8));
                long saved = node.path("recordingStartedAt").asLong(0L);
                if (saved > 0L) {
                    recordingStartedAt = saved;
                    return;
                }
            } catch (Exception e) {
                log.warn("Could not parse analytics-meta.json, recreating metadata");
            }
        }
        recordingStartedAt = System.currentTimeMillis();
        String json = mapper.writeValueAsString(Map.of("recordingStartedAt", recordingStartedAt));
        Files.writeString(metaFile, json, StandardCharsets.UTF_8,
                StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
    }

    private void loadExistingEvents() {
        if (eventsFile == null || !Files.isRegularFile(eventsFile)) {
            return;
        }
        try (BufferedReader reader = Files.newBufferedReader(eventsFile, StandardCharsets.UTF_8)) {
            String line;
            while ((line = reader.readLine()) != null) {
                String trimmed = line.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                try {
                    AnalyticsEvent ev = mapper.readValue(trimmed, AnalyticsEvent.class);
                    if (ev.eventId() != null && seenEventIds.add(ev.eventId())) {
                        events.add(ev);
                        if (TYPE_DOWNLOAD_CLICK.equals(ev.type()) && ev.clickId() != null) {
                            seenClickIds.add(ev.clickId());
                        } else if ((TYPE_FILE_READY.equals(ev.type()) || TYPE_DOWNLOAD_FAILED.equals(ev.type()))
                                && ev.clickId() != null) {
                            outcomeByClickId.putIfAbsent(ev.clickId(), ev.type());
                        }
                        if (ev.timestamp() > 0 && ev.timestamp() < recordingStartedAt) {
                            recordingStartedAt = ev.timestamp();
                        }
                    }
                } catch (Exception ignored) {
                    // Ignore a truncated trailing line after an abrupt power loss.
                }
            }
        } catch (IOException e) {
            log.warn("Could not replay analytics events: {}", e.getMessage());
        }
    }

    public void checkPublicRateLimit(String clientIp) {
        String key = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        Deque<Long> bucket = rateBuckets.computeIfAbsent(key, k -> new ArrayDeque<>());
        long now = System.currentTimeMillis();
        long cutoff = now - RATE_WINDOW_MS;
        int maxPerMin = props.safeRateLimitPerMinute();
        synchronized (bucket) {
            while (!bucket.isEmpty() && bucket.peekFirst() < cutoff) {
                bucket.removeFirst();
            }
            if (bucket.size() >= maxPerMin) {
                throw new ApiException(429, "Quá nhiều yêu cầu thống kê. Hãy thử lại sau.");
            }
            bucket.addLast(now);
        }
    }

    /**
     * Records a public frontend event ({@code page_view} or {@code download_click}).
     * Rejects backend-only outcome types, admin paths, full video URLs, and invalid payloads.
     *
     * @return {@code true} if newly recorded, {@code false} if deduplicated as an already-seen event.
     */
    public boolean recordPublicEvent(
            String eventId,
            String rawType,
            String visitorId,
            String clickId,
            String rawPath,
            String rawPlatform) {
        String type = rawType == null ? "" : rawType.trim().toLowerCase(Locale.ROOT);
        if (!PUBLIC_ALLOWED_TYPES.contains(type)) {
            throw new ApiException(400, "Loại sự kiện thống kê không được phép.");
        }
        String cleanEventId = validateSafeId(eventId, "eventId");
        String cleanVisitorId = validateSafeId(visitorId, "visitorId");
        String cleanPath = sanitizePublicPath(rawPath);
        if (cleanPath == null) {
            throw new ApiException(400, "Đường dẫn trang không hợp lệ cho thống kê công khai.");
        }

        String cleanClickId = null;
        String cleanPlatform = null;
        if (TYPE_DOWNLOAD_CLICK.equals(type)) {
            cleanClickId = validateSafeId(clickId, "clickId");
            cleanPlatform = validatePlatformId(rawPlatform);
            if (cleanPlatform == null) {
                throw new ApiException(400, "Nền tảng tải video không hợp lệ.");
            }
        } else if (rawPlatform != null && !rawPlatform.isBlank()) {
            cleanPlatform = validatePlatformId(rawPlatform);
        }

        AnalyticsEvent event = new AnalyticsEvent(
                cleanEventId,
                System.currentTimeMillis(),
                type,
                cleanVisitorId,
                cleanClickId,
                cleanPath,
                cleanPlatform);

        synchronized (storeLock) {
            if (seenEventIds.contains(event.eventId())) {
                return false;
            }
            if (TYPE_DOWNLOAD_CLICK.equals(type) && seenClickIds.contains(cleanClickId)) {
                return false;
            }
            seenEventIds.add(event.eventId());
            if (TYPE_DOWNLOAD_CLICK.equals(type)) {
                seenClickIds.add(cleanClickId);
            }
            events.add(event);
            appendToDisk(event);
            return true;
        }
    }

    /**
     * Records a backend-verified download terminal outcome linked by {@code clickId}.
     * Guaranteed non-throwing so analytics failures never disrupt video downloads.
     */
    public boolean recordDownloadOutcome(String rawClickId, Platform platform, boolean fileReady) {
        try {
            if (platform == null) {
                return false;
            }
            String clickId = sanitizeOptionalClickId(rawClickId);
            String type = fileReady ? TYPE_FILE_READY : TYPE_DOWNLOAD_FAILED;
            String eventId = "out:" + type + ":" + clickId;

            synchronized (storeLock) {
                if (outcomeByClickId.containsKey(clickId) || seenEventIds.contains(eventId)) {
                    return false;
                }
                AnalyticsEvent event = new AnalyticsEvent(
                        eventId,
                        System.currentTimeMillis(),
                        type,
                        null,
                        clickId,
                        "/download/" + platform.id(),
                        platform.id());
                outcomeByClickId.put(clickId, type);
                seenEventIds.add(eventId);
                events.add(event);
                appendToDisk(event);
                return true;
            }
        } catch (Exception e) {
            log.warn("Analytics outcome recording skipped: {}", e.getMessage());
            return false;
        }
    }

    public static String sanitizeOptionalClickId(String rawClickId) {
        if (rawClickId != null) {
            String trimmed = rawClickId.trim();
            if (SAFE_ID_PATTERN.matcher(trimmed).matches()) {
                return trimmed;
            }
        }
        return "srv-" + java.util.UUID.randomUUID().toString().replace("-", "");
    }

    public static String sanitizePublicPath(String rawPath) {
        if (rawPath == null || rawPath.isBlank()) {
            return null;
        }
        String p = rawPath.trim();
        int q = p.indexOf('?');
        if (q >= 0) {
            p = p.substring(0, q);
        }
        int hash = p.indexOf('#');
        if (hash >= 0) {
            p = p.substring(0, hash);
        }
        if (p.length() > 1 && p.endsWith("/")) {
            p = p.substring(0, p.length() - 1);
        }
        if (!SAFE_PATH_PATTERN.matcher(p).matches()) {
            return null;
        }
        String lower = p.toLowerCase(Locale.ROOT);
        if (lower.equals("/admin") || lower.startsWith("/admin/") || lower.startsWith("/api/")) {
            return null;
        }
        return p;
    }

    public Map<String, Object> summarize(String rawPreset, String fromStr, String toStr, String rawPlatform) {
        LocalDate today = LocalDate.now(REPORT_ZONE);
        String preset = (rawPreset == null || rawPreset.isBlank())
                ? "7d"
                : rawPreset.trim().toLowerCase(Locale.ROOT);

        LocalDate fromDate;
        LocalDate toDate;
        switch (preset) {
            case "today" -> {
                fromDate = today;
                toDate = today;
            }
            case "7d" -> {
                fromDate = today.minusDays(6);
                toDate = today;
            }
            case "30d" -> {
                fromDate = today.minusDays(29);
                toDate = today;
            }
            case "custom" -> {
                fromDate = parseDate(fromStr, "from");
                toDate = parseDate(toStr, "to");
                if (fromDate.isAfter(toDate)) {
                    throw new ApiException(400, "Ngày bắt đầu không được lớn hơn ngày kết thúc.");
                }
                if (fromDate.plusDays(365).isBefore(toDate)) {
                    throw new ApiException(400, "Khoảng thời gian tối đa là 365 ngày.");
                }
            }
            default -> throw new ApiException(400, "Bộ lọc thời gian không hợp lệ.");
        }

        String platformFilter = "all";
        if (rawPlatform != null && !rawPlatform.isBlank() && !"all".equalsIgnoreCase(rawPlatform.trim())) {
            String valid = validatePlatformId(rawPlatform);
            if (valid == null) {
                throw new ApiException(400, "Bộ lọc nền tảng không hợp lệ.");
            }
            platformFilter = valid;
        }

        long startMs = fromDate.atStartOfDay(REPORT_ZONE).toInstant().toEpochMilli();
        long endMs = toDate.plusDays(1).atStartOfDay(REPORT_ZONE).toInstant().toEpochMilli();
        boolean hourly = fromDate.equals(toDate);

        List<AnalyticsEvent> snapshot;
        long startedAt;
        synchronized (storeLock) {
            snapshot = new ArrayList<>(events);
            startedAt = recordingStartedAt;
        }

        long pageViews = 0;
        Set<String> uniqueVisitors = new HashSet<>();
        long downloadClicks = 0;
        long filesReady = 0;
        long downloadFailed = 0;

        Map<String, BucketCounters> buckets = new LinkedHashMap<>();
        if (hourly) {
            for (int h = 0; h < 24; h++) {
                String key = String.format("%02d:00", h);
                buckets.put(key, new BucketCounters(key, String.format("%02dh", h)));
            }
        } else {
            for (LocalDate d = fromDate; !d.isAfter(toDate); d = d.plusDays(1)) {
                String key = d.toString();
                buckets.put(key, new BucketCounters(key, d.format(DAY_LABEL_FMT)));
            }
        }

        Map<String, PlatformCounters> byPlatformMap = new LinkedHashMap<>();
        for (Platform p : Platform.values()) {
            byPlatformMap.put(p.id(), new PlatformCounters(p.id(), p.displayName()));
        }

        for (AnalyticsEvent ev : snapshot) {
            if (ev.timestamp() < startMs || ev.timestamp() >= endMs) {
                continue;
            }
            ZonedDateTime zdt = Instant.ofEpochMilli(ev.timestamp()).atZone(REPORT_ZONE);
            String bucketKey = hourly
                    ? String.format("%02d:00", zdt.getHour())
                    : zdt.toLocalDate().toString();
            BucketCounters bucket = buckets.get(bucketKey);

            if (TYPE_PAGE_VIEW.equals(ev.type())) {
                pageViews++;
                if (ev.visitorId() != null && !ev.visitorId().isBlank()) {
                    uniqueVisitors.add(ev.visitorId());
                }
                if (bucket != null) {
                    bucket.pageViews++;
                }
                continue;
            }

            // Download events (platform filter applies here)
            String evPlatform = ev.platform();
            if (ev.visitorId() != null && !ev.visitorId().isBlank()) {
                uniqueVisitors.add(ev.visitorId());
            }

            if (evPlatform != null) {
                PlatformCounters pc = byPlatformMap.get(evPlatform);
                if (pc != null) {
                    if (TYPE_DOWNLOAD_CLICK.equals(ev.type())) {
                        pc.clicks++;
                    } else if (TYPE_FILE_READY.equals(ev.type())) {
                        pc.filesReady++;
                    } else if (TYPE_DOWNLOAD_FAILED.equals(ev.type())) {
                        pc.failed++;
                    }
                }
            }

            boolean matchesPlatform = "all".equals(platformFilter) || platformFilter.equals(evPlatform);
            if (!matchesPlatform) {
                continue;
            }

            if (TYPE_DOWNLOAD_CLICK.equals(ev.type())) {
                downloadClicks++;
                if (bucket != null) {
                    bucket.downloadClicks++;
                }
            } else if (TYPE_FILE_READY.equals(ev.type())) {
                filesReady++;
                if (bucket != null) {
                    bucket.filesReady++;
                }
            } else if (TYPE_DOWNLOAD_FAILED.equals(ev.type())) {
                downloadFailed++;
                if (bucket != null) {
                    bucket.downloadFailed++;
                }
            }
        }

        List<Map<String, Object>> series = new ArrayList<>();
        for (BucketCounters b : buckets.values()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("key", b.key);
            row.put("label", b.label);
            row.put("pageViews", b.pageViews);
            row.put("downloadClicks", b.downloadClicks);
            row.put("filesReady", b.filesReady);
            row.put("downloadFailed", b.downloadFailed);
            series.add(row);
        }

        List<Map<String, Object>> byPlatform = new ArrayList<>();
        for (PlatformCounters pc : byPlatformMap.values()) {
            if (!"all".equals(platformFilter) && !platformFilter.equals(pc.platform)) {
                continue;
            }
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("platform", pc.platform);
            row.put("name", pc.name);
            row.put("clicks", pc.clicks);
            row.put("filesReady", pc.filesReady);
            row.put("failed", pc.failed);
            byPlatform.add(row);
        }

        Map<String, Object> totals = new LinkedHashMap<>();
        totals.put("pageViews", pageViews);
        totals.put("uniqueVisitors", uniqueVisitors.size());
        totals.put("downloadClicks", downloadClicks);
        totals.put("filesReady", filesReady);
        totals.put("downloadFailed", downloadFailed);

        Map<String, Object> range = new LinkedHashMap<>();
        range.put("preset", preset);
        range.put("from", fromDate.toString());
        range.put("to", toDate.toString());
        range.put("granularity", hourly ? "hour" : "day");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("timezone", REPORT_ZONE.getId());
        result.put("range", range);
        result.put("platform", platformFilter);
        result.put("recordingStartedAt", Instant.ofEpochMilli(startedAt).atZone(REPORT_ZONE).toOffsetDateTime().toString());
        result.put("supportsUserAccounts", false);
        result.put("totals", totals);
        result.put("series", series);
        result.put("byPlatform", byPlatform);
        return result;
    }

    private void appendToDisk(AnalyticsEvent event) {
        if (eventsFile == null) {
            return;
        }
        try (BufferedWriter writer = Files.newBufferedWriter(
                eventsFile,
                StandardCharsets.UTF_8,
                StandardOpenOption.CREATE,
                StandardOpenOption.APPEND,
                StandardOpenOption.WRITE)) {
            writer.write(mapper.writeValueAsString(event));
            writer.newLine();
            writer.flush();
        } catch (IOException e) {
            log.warn("Failed to persist analytics event {}: {}", event.eventId(), e.getMessage());
        }
    }

    private static String validateSafeId(String raw, String field) {
        if (raw == null || raw.isBlank()) {
            throw new ApiException(400, "Thiếu trường " + field + ".");
        }
        String s = raw.trim();
        if (!SAFE_ID_PATTERN.matcher(s).matches()) {
            throw new ApiException(400, "Giá trị " + field + " không hợp lệ.");
        }
        return s;
    }

    private static String validatePlatformId(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return Platform.fromId(raw.trim().toLowerCase(Locale.ROOT)).map(Platform::id).orElse(null);
    }

    private static LocalDate parseDate(String raw, String field) {
        if (raw == null || raw.isBlank()) {
            throw new ApiException(400, "Hãy chọn đầy đủ ngày bắt đầu và kết thúc (" + field + ").");
        }
        try {
            return LocalDate.parse(raw.trim());
        } catch (DateTimeParseException e) {
            throw new ApiException(400, "Định dạng ngày " + field + " không hợp lệ (YYYY-MM-DD).");
        }
    }

    private static final class BucketCounters {
        final String key;
        final String label;
        long pageViews;
        long downloadClicks;
        long filesReady;
        long downloadFailed;

        BucketCounters(String key, String label) {
            this.key = key;
            this.label = label;
        }
    }

    private static final class PlatformCounters {
        final String platform;
        final String name;
        long clicks;
        long filesReady;
        long failed;

        PlatformCounters(String platform, String name) {
            this.platform = platform;
            this.name = name;
        }
    }
}
