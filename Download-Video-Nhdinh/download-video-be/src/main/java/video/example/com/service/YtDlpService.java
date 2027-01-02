package video.example.com.service;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.OptionalInt;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.annotation.PostConstruct;
import video.example.com.config.DownloaderProperties;
import video.example.com.model.ApiException;
import video.example.com.model.ErrorCode;
import video.example.com.model.Platform;
import video.example.com.model.Quality;
import video.example.com.model.VideoInfo;

/**
 * The single place that runs yt-dlp: reading a video's details and downloading it.
 */
@Service
public class YtDlpService {

    private static final Logger log = LoggerFactory.getLogger(YtDlpService.class);

    private static final String FMT = "__FMT__";
    private static final String PROG = "__P__";
    private static final String FILE = "__FILE__";
    private static final Pattern VIDEO_CODEC_PATTERN = Pattern.compile("Stream #\\S+.*?: Video:\\s*([a-zA-Z0-9_]+)");
    private static final Pattern AUDIO_CODEC_PATTERN = Pattern.compile("Stream #\\S+.*?: Audio:\\s*([a-zA-Z0-9_]+)");
    private static final Pattern VIDEO_LINE_PATTERN = Pattern.compile("Stream #\\S+.*?: Video:.*");
    private static final Pattern RESOLUTION_PATTERN = Pattern.compile("\\b(\\d{3,5})x(\\d{3,5})\\b");
    private static final Pattern DURATION_PATTERN = Pattern.compile("Duration:\\s*(\\d+):(\\d+):(\\d+(?:\\.\\d+)?)");
    private static final long PROBE_CACHE_MS = 10 * 60 * 1000L;
    private static final int PROBE_CACHE_MAX = 300;
    private static final int H264_MAX_DIMENSION = 4096;

    private final DownloaderProperties props;
    private final ObjectMapper mapper;
    private final YouTubePreviewCache youtubePreviews;
    private final Map<String, CachedInfo> probeCache = new ConcurrentHashMap<>();

    private volatile String ytDlpVersion;
    private volatile String jsRuntime;
    private volatile boolean ffmpegAvailable;
    private volatile String h264Encoder = "libx264";
    private volatile String hevcEncoder = "libx265";

    private record CachedInfo(VideoInfo info, long at) {
    }

    public YtDlpService(DownloaderProperties props, ObjectMapper mapper, YouTubePreviewCache youtubePreviews) {
        this.props = props;
        this.mapper = mapper;
        this.youtubePreviews = youtubePreviews;
    }

    @PostConstruct
    synchronized void detectTools() {
        ytDlpVersion = runQuick(List.of(props.ytDlpPath(), "--version"));
        jsRuntime = detectJsRuntime();
        ffmpegAvailable = runQuick(List.of(ffmpegBin(), "-version")) != null;
        if (ytDlpVersion == null) {
            log.error("yt-dlp was not found at '{}'. Install it (pip install -U yt-dlp) or set downloader.yt-dlp-path.",
                    props.ytDlpPath());
        } else {
            log.info("yt-dlp {} ready (jsRuntime={})", ytDlpVersion, jsRuntime != null ? jsRuntime : "none");
        }
        if (!ffmpegAvailable) {
            log.warn("ffmpeg not found: downloads fall back to single-file formats and MP3 conversion is off.");
        } else {
            h264Encoder = detectFastestEncoder(List.of("h264_nvenc", "h264_amf", "h264_qsv"), "libx264");
            hevcEncoder = detectFastestEncoder(List.of("hevc_nvenc", "hevc_amf", "hevc_qsv"), "libx265");
            log.info("Video encoders ready: H.264={}, HEVC={}", h264Encoder, hevcEncoder);
        }
        if (!props.cookiesFile().isBlank() && !Files.isRegularFile(Path.of(props.cookiesFile()))) {
            log.warn("Cookies file '{}' does not exist and will be ignored.", props.cookiesFile());
        }
    }

    private String detectJsRuntime() {
        if (runQuick(List.of("deno", "--version")) != null) {
            return "deno";
        }
        if (runQuick(List.of("node", "--version")) != null) {
            return "node";
        }
        return null;
    }

    private String detectFastestEncoder(List<String> candidates, String fallback) {
        for (String candidate : candidates) {
            String ok = runQuick(List.of(
                    ffmpegBin(), "-hide_banner", "-loglevel", "error",
                    "-f", "lavfi", "-i", "color=c=black:s=256x144:d=0.1",
                    "-c:v", candidate, "-pix_fmt", "yuv420p", "-f", "null", "-"));
            if (ok != null) {
                return candidate;
            }
        }
        return fallback;
    }

    String ffmpegBin() {
        if (props.ffmpegLocation().isBlank()) {
            return "ffmpeg";
        }
        Path loc = Path.of(props.ffmpegLocation());
        return loc.toFile().isDirectory() ? loc.resolve("ffmpeg").toString() : props.ffmpegLocation();
    }

    public boolean isAvailable() {
        return ytDlpVersion != null;
    }

    public String version() {
        return ytDlpVersion;
    }

    public boolean ffmpegAvailable() {
        return ffmpegAvailable;
    }

    public String h264Encoder() {
        return h264Encoder;
    }

    public String hevcEncoder() {
        return hevcEncoder;
    }

    // ---------------------------------------------------------------- preview

    public VideoInfo probe(Platform platform, String url) {
        ensureAvailable();
        String cacheKey = platform.id() + "|" + url;
        CachedInfo cached = probeCache.get(cacheKey);
        if (cached != null && System.currentTimeMillis() - cached.at() < PROBE_CACHE_MS) {
            return cached.info();
        }

        try {
            VideoInfo info = runProbeCommand(platform, url, false);
            pruneProbeCache();
            probeCache.put(cacheKey, new CachedInfo(info, System.currentTimeMillis()));
            return info;
        } catch (ApiException firstErr) {
            if (platform == Platform.YOUTUBE && isRetryableYouTubeError(firstErr.code())) {
                log.warn("YouTube primary probe failed for {} ({}), retrying with fallback player clients",
                        UrlSafety.redactForLog(url), firstErr.code());
                VideoInfo info = runProbeCommand(platform, url, true);
                pruneProbeCache();
                probeCache.put(cacheKey, new CachedInfo(info, System.currentTimeMillis()));
                return info;
            }
            throw firstErr;
        }
    }

    private VideoInfo runProbeCommand(Platform platform, String url, boolean youtubeFallbackClient) {
        List<String> cmd = baseCommand();
        if (platform == Platform.YOUTUBE && youtubeFallbackClient) {
            cmd.addAll(List.of("--extractor-args", "youtube:player_client=android_vr,tv_embedded,ios,web"));
        }
        cmd.add("-J");
        cmd.add("--skip-download");
        cmd.add("--no-warnings");
        cmd.add("--");
        cmd.add(url);

        Process process = null;
        try {
            ProcessBuilder pb = new ProcessBuilder(cmd);
            applyEnv(pb);
            process = pb.start();
            process.getOutputStream().close();
            final Process p = process;
            CompletableFuture<String> stderr = CompletableFuture.supplyAsync(() -> readAll(p.getErrorStream()));
            CompletableFuture<String> stdout = CompletableFuture.supplyAsync(() -> readAll(p.getInputStream()));
            if (!process.waitFor(props.probeTimeoutSeconds(), TimeUnit.SECONDS)) {
                destroyTree(process);
                throw new ApiException(504, ErrorCode.TIMEOUT, "Nền tảng phản hồi quá chậm. Hãy thử lại.");
            }
            String out = stdout.get(5, TimeUnit.SECONDS);
            String err = stderr.get(5, TimeUnit.SECONDS);
            if (process.exitValue() != 0 || out.isBlank()) {
                log.warn("Preview failed for {}: {}", UrlSafety.redactForLog(url), ErrorTranslator.lastErrorLine(err));
                ErrorTranslator.TranslatedError translated = ErrorTranslator.classify(err);
                throw new ApiException(422, translated.code(), translated.message());
            }
            JsonNode root = mapper.readTree(out);
            VideoInfo info = toVideoInfo(platform, root);
            if (platform == Platform.YOUTUBE) {
                youtubePreviews.put(url, root, out, System.currentTimeMillis());
            }
            return info;
        } catch (ApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(503, "Máy chủ đang dừng. Hãy thử lại sau.");
        } catch (Exception e) {
            log.error("Preview error for {}", UrlSafety.redactForLog(url), e);
            throw new ApiException(500, ErrorTranslator.GENERIC);
        } finally {
            if (process != null && process.isAlive()) {
                destroyTree(process);
            }
        }
    }

    private void pruneProbeCache() {
        long cutoff = System.currentTimeMillis() - PROBE_CACHE_MS;
        probeCache.entrySet().removeIf(e -> e.getValue().at() < cutoff);
        while (probeCache.size() >= PROBE_CACHE_MAX) {
            String oldestKey = probeCache.entrySet().stream()
                    .min(Comparator.comparingLong(e -> e.getValue().at()))
                    .map(Map.Entry::getKey)
                    .orElse(null);
            if (oldestKey == null) {
                break;
            }
            probeCache.remove(oldestKey);
        }
    }

    public VideoInfo toVideoInfo(Platform platform, JsonNode root) {
        JsonNode node = root;
        if ("playlist".equals(text(root, "_type")) && root.path("entries").isArray()) {
            for (JsonNode entry : root.path("entries")) {
                if (entry != null && !entry.isNull()) {
                    node = entry;
                    break;
                }
            }
        }

        String title = firstNonBlank(text(node, "title"), text(node, "description"), text(root, "title"));
        if (title == null || title.isBlank()) {
            title = "Video " + platform.displayName();
        }
        title = title.replaceAll("\\s+", " ").trim();
        if (title.length() > 160) {
            title = title.substring(0, 157) + "...";
        }

        String thumbnail = text(node, "thumbnail");
        if (thumbnail == null && node.path("thumbnails").isArray() && node.path("thumbnails").size() > 0) {
            JsonNode thumbs = node.path("thumbnails");
            thumbnail = text(thumbs.get(thumbs.size() - 1), "url");
        }

        TreeSet<Integer> heights = new TreeSet<>(Comparator.reverseOrder());
        TreeMap<Integer, FormatCandidate> tierBest = new TreeMap<>(Comparator.reverseOrder());
        Map<Integer, Long> bucketKnownSize = new HashMap<>();
        boolean audio = false;
        long bestAudioSize = 0;
        double maxFps = node.path("fps").isNumber() ? node.path("fps").asDouble(0) : 0;
        int bestH = 0;
        int bestW = 0;
        int bestScore = 0;
        boolean anyTopHdr = false;
        for (JsonNode f : node.path("formats")) {
            String vcodec = text(f, "vcodec");
            String acodec = text(f, "acodec");
            Long fmtSize = formatFilesize(f);
            if (acodec != null && !"none".equals(acodec)) {
                audio = true;
                if (("none".equals(vcodec) || vcodec == null) && fmtSize != null && fmtSize > bestAudioSize) {
                    bestAudioSize = fmtSize;
                }
            }
            int h = f.path("height").asInt(0);
            int w = f.path("width").asInt(0);
            if (h >= 144 && vcodec != null && !"none".equals(vcodec)) {
                int bucket = platform == Platform.YOUTUBE
                        ? snapDownHeight(w > 0 ? Math.min(w, h) : h)
                        : normaliseHeight(h);
                double fFps = f.path("fps").isNumber() ? f.path("fps").asDouble(0) : 0;
                int roundedFps = fFps > 0 ? (int) Math.round(fFps) : 0;
                String normCodec = normalizeCodec(vcodec);
                boolean isHdr = isHdrFormat(f);
                boolean hasAudio = acodec != null && !"none".equals(acodec);
                double tbr = f.path("tbr").isNumber() ? f.path("tbr").asDouble(0) : 0;
                if (bucket >= 144) {
                    heights.add(bucket);
                    if (fmtSize != null) {
                        bucketKnownSize.merge(bucket, fmtSize, Math::max);
                    }
                    FormatCandidate cand = new FormatCandidate(bucket, roundedFps, normCodec, isHdr, fmtSize, hasAudio,
                            tbr);
                    FormatCandidate prev = tierBest.get(bucket);
                    if (prev == null || cand.isPreferredOver(prev)) {
                        tierBest.put(bucket, cand);
                    }
                }
                int score = platform == Platform.YOUTUBE ? (w > 0 ? Math.min(w, h) : h) : h;
                if (score > bestScore) {
                    bestScore = score;
                    bestH = h;
                    bestW = w;
                    anyTopHdr = isHdr;
                } else if (score == bestScore && isHdr) {
                    anyTopHdr = true;
                }
                if (fFps > 0) {
                    maxFps = Math.max(maxFps, fFps);
                }
            }
        }
        if (!node.has("formats")) {
            audio = true;
        }
        Integer fps = maxFps > 0 ? (int) Math.round(maxFps) : null;
        Integer nodeW = node.path("width").isNumber() ? node.path("width").asInt() : null;
        Integer nodeH = node.path("height").isNumber() ? node.path("height").asInt() : null;
        if (bestH > 0 && (nodeH == null || bestH > nodeH)) {
            nodeH = bestH;
            if (bestW > 0) {
                nodeW = bestW;
            }
        }

        List<VideoInfo.QualityDetail> qualityDetails = new ArrayList<>();
        for (FormatCandidate c : tierBest.values()) {
            Long estSize = c.filesize() != null ? c.filesize() : bucketKnownSize.get(c.height());
            if (estSize != null && !c.hasAudio() && bestAudioSize > 0) {
                estSize = estSize + bestAudioSize;
            }
            qualityDetails.add(new VideoInfo.QualityDetail(
                    c.height(),
                    c.fps() > 0 ? c.fps() : null,
                    c.vcodec(),
                    c.hdr(),
                    estSize));
        }

        String topVcodec = !qualityDetails.isEmpty()
                ? qualityDetails.get(0).vcodec()
                : normalizeCodec(text(node, "vcodec"));
        boolean hdr = anyTopHdr || isHdrFormat(node);

        Long size = longOrNull(node, "filesize");
        if (size == null) {
            size = longOrNull(node, "filesize_approx");
        }
        if (size == null && node.path("requested_formats").isArray()) {
            long sum = 0;
            for (JsonNode f : node.path("requested_formats")) {
                Long s = formatFilesize(f);
                if (s != null) {
                    sum += s;
                }
            }
            size = sum > 0 ? sum : null;
        }
        if (size == null && !qualityDetails.isEmpty()) {
            size = qualityDetails.get(0).filesize();
        }

        return new VideoInfo(
                platform.id(),
                text(node, "id"),
                title,
                firstNonBlank(text(node, "uploader"), text(node, "channel"), text(node, "uploader_id")),
                thumbnail,
                node.path("duration").isNumber() ? node.path("duration").asDouble() : null,
                nodeW,
                nodeH,
                fps,
                size,
                new ArrayList<>(heights),
                audio,
                firstNonBlank(text(node, "webpage_url"), text(root, "webpage_url")),
                topVcodec,
                hdr,
                qualityDetails);
    }

    private record FormatCandidate(int height, int fps, String vcodec, boolean hdr, Long filesize, boolean hasAudio,
            double tbr) {
        boolean isPreferredOver(FormatCandidate other) {
            if (this.fps != other.fps) {
                return this.fps > other.fps;
            }
            int myRank = codecCompatRank(this.vcodec);
            int otherRank = codecCompatRank(other.vcodec);
            if (myRank != otherRank) {
                return myRank > otherRank;
            }
            if (this.hdr != other.hdr) {
                return !this.hdr;
            }
            return this.tbr > other.tbr;
        }
    }

    private static int codecCompatRank(String codec) {
        if (codec == null) {
            return 0;
        }
        return switch (codec) {
            case "h264" -> 4;
            case "vp9" -> 3;
            case "hevc" -> 2;
            case "av1" -> 1;
            default -> 0;
        };
    }

    public static String normalizeCodec(String raw) {
        if (raw == null || raw.isBlank() || "none".equalsIgnoreCase(raw)) {
            return null;
        }
        String c = raw.trim().toLowerCase(Locale.ROOT);
        if (c.startsWith("avc") || c.startsWith("h264") || c.startsWith("x264")) {
            return "h264";
        }
        if (c.startsWith("vp09") || c.startsWith("vp9")) {
            return "vp9";
        }
        if (c.startsWith("av01") || c.startsWith("av1")) {
            return "av1";
        }
        if (c.startsWith("hev") || c.startsWith("hvc") || c.startsWith("h265") || c.startsWith("x265")) {
            return "hevc";
        }
        int dot = c.indexOf('.');
        return dot > 0 ? c.substring(0, dot) : c;
    }

    private static boolean isHdrFormat(JsonNode f) {
        String dr = text(f, "dynamic_range");
        return dr != null && !dr.equalsIgnoreCase("sdr");
    }

    private static Long formatFilesize(JsonNode f) {
        Long s = longOrNull(f, "filesize");
        return s != null ? s : longOrNull(f, "filesize_approx");
    }

    /** Snaps odd heights (e.g. 1012 on a vertical clip) to the nearest common label. */
    private static int normaliseHeight(int h) {
        int[] steps = { 4320, 2160, 1440, 1080, 720, 480, 360, 240, 144 };
        for (int s : steps) {
            if (h >= s * 0.9) {
                return s;
            }
        }
        return 144;
    }

    /**
     * Strictly maps a YouTube effective resolution to a standard tier that NEVER exceeds the
     * actual source resolution (prevents advertising higher quality than the source provides).
     */
    private static int snapDownHeight(int effectivePx) {
        int[] steps = { 4320, 2160, 1440, 1080, 720, 480, 360, 240, 144 };
        for (int s : steps) {
            if (effectivePx >= s) {
                return s;
            }
        }
        return effectivePx >= 144 ? 144 : 0;
    }

    // ---------------------------------------------------------------- download

    /**
     * Downloads into {@code dir} and returns the finished file. Blocks until yt-dlp exits.
     *
     * @param processSink receives the running process so the caller can cancel it
     */
    public Path download(Platform platform, String url, Quality quality, Path dir, DownloadListener listener,
            Consumer<Process> processSink) throws IOException, InterruptedException {
        return download(platform, url, quality, false, dir, listener, processSink);
    }

    public Path download(Platform platform, String url, Quality quality, boolean originalCodec, Path dir,
            DownloadListener listener, Consumer<Process> processSink) throws IOException, InterruptedException {
        ensureAvailable();
        if (platform == Platform.YOUTUBE && !ffmpegAvailable) {
            throw new ApiException(503, ErrorCode.FFMPEG_MISSING,
                    "Máy chủ chưa cài FFmpeg nên chưa thể ghép luồng hình ảnh và âm thanh chất lượng cao từ YouTube. "
                            + "Hãy cài FFmpeg vào PATH hoặc cấu hình downloader.ffmpeg-location rồi thử lại.");
        }
        Files.createDirectories(dir);

        byte[] preview = platform == Platform.YOUTUBE ? youtubePreviews.get(url, System.currentTimeMillis()) : null;
        try {
            return runYtDlpDownload(platform, url, quality, originalCodec, dir, listener, processSink, null, false, preview);
        } catch (MergeContainerException muxErr) {
            // Direct MP4 stream-copy remux failed on an unusual codec pair: retry lossless MKV remux first
            log.warn("Direct MP4 remux failed for {} ({}), retrying lossless MKV merge",
                    UrlSafety.redactForLog(url), muxErr.getMessage());
            cleanDirTempFiles(dir);
            return runYtDlpDownload(platform, url, quality, originalCodec, dir, listener, processSink, "mkv", false, null);
        } catch (DownloadFailedException dlErr) {
            if (platform == Platform.YOUTUBE && isRetryableYouTubeError(dlErr.code())) {
                // Expired media URLs need a fresh extraction with the normal client.
                boolean alternateClient = preview == null;
                if (preview != null) youtubePreviews.invalidate(url, preview);
                log.warn("YouTube download failed for {} ({}), retrying with a fresh extraction",
                        UrlSafety.redactForLog(url), dlErr.code());
                cleanDirTempFiles(dir);
                listener.onStage("fetching");
                try {
                    return runYtDlpDownload(platform, url, quality, originalCodec, dir, listener, processSink, null,
                            alternateClient, null);
                } catch (MergeContainerException muxErr2) {
                    cleanDirTempFiles(dir);
                    return runYtDlpDownload(platform, url, quality, originalCodec, dir, listener, processSink, "mkv",
                            alternateClient, null);
                }
            }
            throw dlErr;
        }
    }

    private static boolean isRetryableYouTubeError(String code) {
        if (code == null || code.isBlank()) {
            return true;
        }
        return switch (code) {
            case ErrorCode.VIDEO_PRIVATE, ErrorCode.VIDEO_UNAVAILABLE, ErrorCode.DRM_OR_PAID,
                    ErrorCode.AGE_RESTRICTED, ErrorCode.LIVE_UNSUPPORTED, ErrorCode.GEO_RESTRICTED,
                    ErrorCode.INVALID_URL, ErrorCode.UNSUPPORTED_PLATFORM, ErrorCode.FILESIZE_EXCEEDED ->
                false;
            default -> true;
        };
    }

    private Path runYtDlpDownload(Platform platform, String url, Quality quality, boolean originalCodec, Path dir,
            DownloadListener listener, Consumer<Process> processSink, String overrideMergeFormat,
            boolean youtubeFallbackClient, byte[] preview)
            throws IOException, InterruptedException {
        List<String> cmd = baseCommand();
        if (platform == Platform.YOUTUBE && youtubeFallbackClient) {
            cmd.addAll(List.of("--extractor-args", "youtube:player_client=android_vr,tv_embedded,ios,web"));
        }
        cmd.addAll(formatArgs(platform, quality, overrideMergeFormat, originalCodec));
        if (platform == Platform.YOUTUBE && !youtubeFallbackClient) {
            cmd.addAll(List.of("--concurrent-fragments", "4", "--http-chunk-size", "10M"));
        } else {
            cmd.addAll(List.of("--concurrent-fragments", "4"));
        }
        cmd.addAll(List.of(
                "--newline", "--no-simulate", "--progress", "--no-mtime", "--windows-filenames",
                "--max-filesize", props.maxFilesize(),
                "--print", "before_dl:" + FMT + "%(format_id)s",
                "--print", "after_move:" + FILE + "%(filepath)s",
                "--progress-template",
                "download:" + PROG + "%(info.format_id)s|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
                "-P", dir.toString(),
                "-o", "%(title).80B [%(id)s].%(ext)s"));
        // Use stdin so neither signed URLs nor metadata files persist in the job directory.
        cmd.addAll(preview == null ? List.of("--", url) : List.of("--load-info-json", "-"));

        ProcessBuilder pb = new ProcessBuilder(cmd);
        pb.redirectErrorStream(true);
        applyEnv(pb);
        Process process = pb.start();
        processSink.accept(process);
        try (var input = process.getOutputStream()) {
            if (preview != null) input.write(preview);
        } catch (IOException e) {
            destroyTree(process);
            if (preview == null || Thread.currentThread().isInterrupted()) throw e;
            throw new DownloadFailedException(ErrorTranslator.GENERIC);
        }

        ProgressTracker tracker = new ProgressTracker();
        Deque<String> tail = new ArrayDeque<>();
        Path reported = null;
        boolean processingSent = false;
        boolean downloadingSent = false;

        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.startsWith(FMT)) {
                    tracker.setFormat(line.substring(FMT.length()).trim());
                } else if (line.startsWith(PROG)) {
                    if (!downloadingSent) {
                        listener.onStage("downloading");
                        downloadingSent = true;
                    }
                    String[] parts = line.substring(PROG.length()).split("\\|", -1);
                    String partId = parts.length > 0 ? parts[0] : "";
                    OptionalInt pct = tracker.update(partId, parts.length > 1 ? parts[1] : null);
                    if (pct.isPresent()) {
                        listener.onProgress(pct.getAsInt(), clean(parts.length > 2 ? parts[2] : null),
                                clean(parts.length > 3 ? parts[3] : null));
                    }
                    if (tracker.allPartsDone() && !processingSent) {
                        listener.onStage("processing");
                        processingSent = true;
                    }
                } else if (line.startsWith(FILE)) {
                    reported = Path.of(line.substring(FILE.length()).trim());
                } else if (!line.isBlank()) {
                    tail.addLast(line);
                    if (tail.size() > 40) {
                        tail.removeFirst();
                    }
                }
            }
        }

        int exit = process.waitFor();
        String output = String.join("\n", tail);
        if (exit != 0) {
            if (platform == Platform.YOUTUBE && overrideMergeFormat == null && isContainerMergeError(output)) {
                throw new MergeContainerException(ErrorTranslator.lastErrorLine(output));
            }
            log.warn("yt-dlp exit {} for {}: {}", exit, UrlSafety.redactForLog(url), ErrorTranslator.lastErrorLine(output));
            ErrorTranslator.TranslatedError translated = ErrorTranslator.classify(output);
            throw new DownloadFailedException(translated.code(), translated.message());
        }

        Path file = reported != null && Files.isRegularFile(reported) ? reported : findOutput(dir);
        if (file == null) {
            log.warn("yt-dlp finished without a file for {}: {}", UrlSafety.redactForLog(url), ErrorTranslator.lastErrorLine(output));
            if (output.toLowerCase().contains("max-filesize")) {
                ErrorTranslator.TranslatedError translated = ErrorTranslator.classify("max-filesize");
                throw new DownloadFailedException(translated.code(), translated.message());
            }
            throw new DownloadFailedException(ErrorCode.PROCESSING_FAILED, ErrorTranslator.GENERIC);
        }

        if (!quality.isAudio() && ffmpegAvailable) {
            if (platform == Platform.YOUTUBE) {
                file = handleYouTubePostProcess(file, originalCodec, listener, processSink);
            } else {
                file = ensureH264Compatible(file, listener, processSink);
            }
        }
        return file;
    }

    private Path handleYouTubePostProcess(Path file, boolean originalCodec, DownloadListener listener,
            Consumer<Process> processSink) throws IOException, InterruptedException {
        MediaInfo info = detectMediaInfo(file);
        String normCodec = normalizeCodec(info.videoCodec());

        if (originalCodec) {
            if (normCodec != null) {
                listener.onMeta("codec", normCodec);
            }
            listener.onMeta("transcoded", false);
            return file;
        }

        if (normCodec == null || "h264".equals(normCodec)) {
            listener.onMeta("codec", "h264");
            listener.onMeta("transcoded", false);
            return file;
        }

        int maxDim = Math.max(info.width(), info.height());
        if (maxDim <= H264_MAX_DIMENSION) {
            Path converted = transcodeToH264(file, null, info, 21, listener, processSink);
            boolean didConvert = converted != file || "h264".equals(normalizeCodec(detectMediaInfo(converted).videoCodec()));
            listener.onMeta("codec", didConvert ? "h264" : normCodec);
            listener.onMeta("transcoded", didConvert);
            return converted;
        }

        // > 4096px (8K): H.264 NVENC has a hard 4096px limit. Use hardware HEVC (10-bit when HDR) if available.
        if (!"libx265".equals(hevcEncoder)) {
            Path converted = transcodeToHevc(file, info, listener, processSink);
            boolean didConvert = converted != file || "hevc".equals(normalizeCodec(detectMediaInfo(converted).videoCodec()));
            listener.onMeta("codec", didConvert ? "hevc" : normCodec);
            listener.onMeta("transcoded", didConvert);
            return converted;
        }

        // No hardware HEVC encoder: keep lossless original without stalling CPU on 8K software encode.
        listener.onMeta("codec", normCodec);
        listener.onMeta("transcoded", false);
        return file;
    }

    private static boolean isContainerMergeError(String output) {
        if (output == null || output.isBlank()) {
            return false;
        }
        String lower = output.toLowerCase();
        return (lower.contains("ffmpeg") || lower.contains("merger"))
                && (lower.contains("could not find tag for codec")
                        || lower.contains("mux")
                        || lower.contains("invalid argument")
                        || lower.contains("unable to merge"));
    }

    private static void cleanDirTempFiles(Path dir) {
        try (Stream<Path> files = Files.list(dir)) {
            files.filter(Files::isRegularFile).forEach(p -> {
                try {
                    Files.deleteIfExists(p);
                } catch (IOException ignored) {
                    // best effort
                }
            });
        } catch (IOException ignored) {
            // best effort
        }
    }

    public record MediaInfo(String videoCodec, String audioCodec, int width, int height, double durationSec,
            boolean is10BitOrHdr) {
    }

    /**
     * Checks the finished video stream codec; if it is not H.264 (e.g. AV1/VP9/HEVC which Windows
     * Media Player and older players cannot decode), transcodes to H.264/AAC MP4 while preserving
     * exact native frame rate (60fps / VFR passthrough).
     */
    public Path ensureH264Compatible(Path file, DownloadListener listener, Consumer<Process> processSink)
            throws IOException, InterruptedException {
        MediaInfo info = detectMediaInfo(file);
        if (info.videoCodec() == null || "h264".equalsIgnoreCase(info.videoCodec())) {
            return file;
        }
        return transcodeToH264(file, null, info, 20, listener, processSink);
    }

    public Path transcodeToH264(Path file, String extraVideoFilter, DownloadListener listener,
            Consumer<Process> processSink) throws IOException, InterruptedException {
        MediaInfo info = detectMediaInfo(file);
        return transcodeToH264(file, extraVideoFilter, info, 20, listener, processSink);
    }

    private Path transcodeToH264(Path file, String extraVideoFilter, MediaInfo info, int qualityCq,
            DownloadListener listener, Consumer<Process> processSink) throws IOException, InterruptedException {
        log.info("Transcoding {} ({} {}x{}) to H.264 via {} (filter={}, native FPS passthrough)",
                file.getFileName(), info.videoCodec(), info.width(), info.height(), h264Encoder,
                extraVideoFilter != null ? "delogo" : "none");
        if (extraVideoFilter == null) {
            listener.onStage("transcoding");
        }

        String origName = file.getFileName().toString();
        String baseName = origName.contains(".") ? origName.substring(0, origName.lastIndexOf('.')) : origName;
        Path out = file.resolveSibling(baseName + ".h264.mp4");
        boolean copyAudio = "aac".equalsIgnoreCase(info.audioCodec());

        boolean ok = runH264Transcode(h264Encoder, file, out, extraVideoFilter, copyAudio, qualityCq,
                info.durationSec(), listener, processSink);
        if (!ok && !"libx264".equals(h264Encoder)) {
            log.warn("Hardware encoder {} failed for {}; falling back to libx264", h264Encoder, file.getFileName());
            Files.deleteIfExists(out);
            ok = runH264Transcode("libx264", file, out, extraVideoFilter, copyAudio, qualityCq,
                    info.durationSec(), listener, processSink);
        }
        if (!ok || !Files.isRegularFile(out) || Files.size(out) == 0) {
            Files.deleteIfExists(out);
            return file;
        }
        Path finalPath = file.resolveSibling(baseName + ".mp4");
        if (!finalPath.equals(file)) {
            Files.deleteIfExists(file);
        }
        Files.move(out, finalPath, StandardCopyOption.REPLACE_EXISTING);
        return finalPath;
    }

    private boolean runH264Transcode(String encoder, Path in, Path out, String extraVideoFilter, boolean copyAudio,
            int qualityCq, double durationSec, DownloadListener listener, Consumer<Process> processSink)
            throws IOException, InterruptedException {
        String cq = String.valueOf(qualityCq);
        String vf = (extraVideoFilter != null && !extraVideoFilter.isBlank())
                ? extraVideoFilter + ",scale=trunc(iw/2)*2:trunc(ih/2)*2"
                : "scale=trunc(iw/2)*2:trunc(ih/2)*2";
        List<String> ffCmd = new ArrayList<>(List.of(
                ffmpegBin(), "-y", "-hide_banner", "-loglevel", "error", "-nostats", "-progress", "pipe:1",
                "-i", in.toString(),
                "-vf", vf));
        switch (encoder) {
            case "h264_nvenc" -> ffCmd.addAll(List.of(
                    "-c:v", "h264_nvenc", "-preset", "p4", "-cq", cq, "-profile:v", "high"));
            case "h264_amf" -> ffCmd.addAll(List.of(
                    "-c:v", "h264_amf", "-quality", "balanced", "-qp_i", cq, "-qp_p", cq));
            case "h264_qsv" -> ffCmd.addAll(List.of(
                    "-c:v", "h264_qsv", "-global_quality", cq));
            default -> ffCmd.addAll(List.of(
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", cq, "-profile:v", "high"));
        }
        ffCmd.addAll(List.of("-pix_fmt", "yuv420p", "-fps_mode", "passthrough"));
        if (copyAudio) {
            ffCmd.addAll(List.of("-c:a", "copy"));
        } else {
            ffCmd.addAll(List.of("-c:a", "aac", "-b:a", "192k"));
        }
        ffCmd.addAll(List.of("-movflags", "+faststart", out.toString()));

        return runFfmpegWithProgress(ffCmd, "H.264 (" + encoder + ")", durationSec, listener, processSink);
    }

    private Path transcodeToHevc(Path file, MediaInfo info, DownloadListener listener, Consumer<Process> processSink)
            throws IOException, InterruptedException {
        log.info("Transcoding 8K {} ({} {}x{}, 10bit={}) to HEVC via {}",
                file.getFileName(), info.videoCodec(), info.width(), info.height(), info.is10BitOrHdr(), hevcEncoder);
        listener.onStage("transcoding");

        String origName = file.getFileName().toString();
        String baseName = origName.contains(".") ? origName.substring(0, origName.lastIndexOf('.')) : origName;
        Path out = file.resolveSibling(baseName + ".hevc.mp4");
        boolean copyAudio = "aac".equalsIgnoreCase(info.audioCodec());

        List<String> ffCmd = new ArrayList<>(List.of(
                ffmpegBin(), "-y", "-hide_banner", "-loglevel", "error", "-nostats", "-progress", "pipe:1",
                "-i", file.toString()));
        switch (hevcEncoder) {
            case "hevc_nvenc" -> {
                ffCmd.addAll(List.of("-c:v", "hevc_nvenc", "-preset", "p4", "-cq", "22"));
                if (info.is10BitOrHdr()) {
                    ffCmd.addAll(List.of("-profile:v", "main10", "-pix_fmt", "p010le"));
                } else {
                    ffCmd.addAll(List.of("-pix_fmt", "yuv420p"));
                }
            }
            case "hevc_amf" -> ffCmd.addAll(List.of(
                    "-c:v", "hevc_amf", "-quality", "balanced", "-qp_i", "19", "-qp_p", "19", "-pix_fmt", "yuv420p"));
            case "hevc_qsv" -> ffCmd.addAll(List.of(
                    "-c:v", "hevc_qsv", "-global_quality", "19", "-pix_fmt", "yuv420p"));
            default -> {
                return file;
            }
        }
        ffCmd.addAll(List.of("-tag:v", "hvc1", "-fps_mode", "passthrough"));
        if (copyAudio) {
            ffCmd.addAll(List.of("-c:a", "copy"));
        } else {
            ffCmd.addAll(List.of("-c:a", "aac", "-b:a", "192k"));
        }
        ffCmd.addAll(List.of("-movflags", "+faststart", out.toString()));

        boolean ok = runFfmpegWithProgress(ffCmd, "HEVC (" + hevcEncoder + ")", info.durationSec(), listener,
                processSink);
        if (!ok || !Files.isRegularFile(out) || Files.size(out) == 0) {
            Files.deleteIfExists(out);
            return file;
        }
        Path finalPath = file.resolveSibling(baseName + ".mp4");
        if (!finalPath.equals(file)) {
            Files.deleteIfExists(file);
        }
        Files.move(out, finalPath, StandardCopyOption.REPLACE_EXISTING);
        return finalPath;
    }

    private boolean runFfmpegWithProgress(List<String> ffCmd, String label, double durationSec,
            DownloadListener listener, Consumer<Process> processSink) throws IOException, InterruptedException {
        ProcessBuilder pb = new ProcessBuilder(ffCmd);
        pb.redirectErrorStream(true);
        applyEnv(pb);
        Process ff = pb.start();
        ff.getOutputStream().close();
        processSink.accept(ff);

        Deque<String> errTail = new ArrayDeque<>();
        int lastPct = -1;
        long lastEmitMs = 0L;
        String currentSpeed = null;
        double currentSpeedFactor = 0.0;

        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(ff.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.startsWith("speed=")) {
                    String s = line.substring("speed=".length()).trim();
                    if (!s.isEmpty() && !s.equalsIgnoreCase("N/A")) {
                        currentSpeed = s;
                        currentSpeedFactor = parseSpeedFactor(s);
                    }
                } else if (line.startsWith("out_time_us=") || line.startsWith("out_time_ms=")) {
                    OptionalInt pctOpt = parseFfmpegProgressPercent(line, durationSec);
                    if (pctOpt.isPresent()) {
                        int pct = pctOpt.getAsInt();
                        long now = System.currentTimeMillis();
                        if (pct != lastPct || now - lastEmitMs >= 500L) {
                            String eta = formatTranscodeEta(durationSec, pct, currentSpeedFactor);
                            listener.onProgress(pct, currentSpeed, eta);
                            lastPct = pct;
                            lastEmitMs = now;
                        }
                    }
                } else if (!line.contains("=") && !line.isBlank()) {
                    errTail.addLast(line);
                    if (errTail.size() > 25) {
                        errTail.removeFirst();
                    }
                }
            }
        }

        int exit = ff.waitFor();
        if (exit != 0) {
            log.warn("FFmpeg {} exited {}: {}", label, exit, String.join("\n", errTail));
            return false;
        }
        return true;
    }

    public static OptionalInt parseFfmpegProgressPercent(String line, double durationSec) {
        if (line == null || durationSec <= 0.0) {
            return OptionalInt.empty();
        }
        int eq = line.indexOf('=');
        if (eq < 0) {
            return OptionalInt.empty();
        }
        String key = line.substring(0, eq).trim();
        if (!"out_time_us".equals(key) && !"out_time_ms".equals(key)) {
            return OptionalInt.empty();
        }
        try {
            long micros = Long.parseLong(line.substring(eq + 1).trim());
            if (micros <= 0) {
                return OptionalInt.empty();
            }
            double sec = micros / 1_000_000.0;
            int pct = (int) Math.round((sec / durationSec) * 100.0);
            return OptionalInt.of(Math.max(1, Math.min(99, pct)));
        } catch (NumberFormatException e) {
            return OptionalInt.empty();
        }
    }

    private static double parseSpeedFactor(String speedStr) {
        if (speedStr == null) {
            return 0.0;
        }
        String s = speedStr.trim().toLowerCase(Locale.ROOT);
        if (s.endsWith("x")) {
            s = s.substring(0, s.length() - 1).trim();
        }
        try {
            double v = Double.parseDouble(s);
            return v > 0.0 ? v : 0.0;
        } catch (NumberFormatException e) {
            return 0.0;
        }
    }

    private static String formatTranscodeEta(double durationSec, int pct, double speedFactor) {
        if (durationSec <= 0.0 || speedFactor <= 0.0) {
            return null;
        }
        double remainingVideoSec = durationSec * (1.0 - (pct / 100.0));
        long etaSec = Math.max(0L, Math.round(remainingVideoSec / speedFactor));
        long mins = etaSec / 60;
        long secs = etaSec % 60;
        return String.format("%02d:%02d", mins, secs);
    }

    public Path extractMp3(Path inputFile, DownloadListener listener, Consumer<Process> processSink)
            throws IOException, InterruptedException {
        if (!ffmpegAvailable) {
            return inputFile;
        }
        listener.onStage("processing");
        String origName = inputFile.getFileName().toString();
        String baseName = origName.contains(".") ? origName.substring(0, origName.lastIndexOf('.')) : origName;
        Path out = inputFile.resolveSibling(baseName + ".mp3");

        ProcessBuilder pb = new ProcessBuilder(
                ffmpegBin(), "-y", "-hide_banner", "-loglevel", "error",
                "-i", inputFile.toString(),
                "-vn", "-c:a", "libmp3lame", "-q:a", "0",
                out.toString());
        pb.redirectErrorStream(true);
        applyEnv(pb);
        Process ff = pb.start();
        ff.getOutputStream().close();
        processSink.accept(ff);

        String errOut = readAll(ff.getInputStream());
        int exit = ff.waitFor();
        if (exit != 0 || !Files.isRegularFile(out)) {
            Files.deleteIfExists(out);
            log.warn("MP3 extraction failed (exit {}): {}", exit, errOut);
            throw new DownloadFailedException("Không tách được âm thanh MP3 từ video này.");
        }
        Files.deleteIfExists(inputFile);
        return out;
    }

    private MediaInfo detectMediaInfo(Path file) {
        try {
            ProcessBuilder pb = new ProcessBuilder(ffmpegBin(), "-hide_banner", "-i", file.toString());
            pb.redirectErrorStream(true);
            applyEnv(pb);
            Process p = pb.start();
            p.getOutputStream().close();
            CompletableFuture<String> out = CompletableFuture.supplyAsync(() -> readAll(p.getInputStream()));
            if (!p.waitFor(10, TimeUnit.SECONDS)) {
                destroyTree(p);
                return new MediaInfo(null, null, 0, 0, 0.0, false);
            }
            String text = out.get(2, TimeUnit.SECONDS);
            return parseMediaInfo(text);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new MediaInfo(null, null, 0, 0, 0.0, false);
        } catch (Exception e) {
            return new MediaInfo(null, null, 0, 0, 0.0, false);
        }
    }

    public static MediaInfo parseMediaInfo(String ffmpegOutput) {
        String vcodec = parseVideoCodec(ffmpegOutput);
        String acodec = parseAudioCodec(ffmpegOutput);
        int width = 0;
        int height = 0;
        boolean is10BitOrHdr = false;
        if (ffmpegOutput != null) {
            Matcher lineMatcher = VIDEO_LINE_PATTERN.matcher(ffmpegOutput);
            if (lineMatcher.find()) {
                String vline = lineMatcher.group();
                Matcher res = RESOLUTION_PATTERN.matcher(vline);
                if (res.find()) {
                    width = Integer.parseInt(res.group(1));
                    height = Integer.parseInt(res.group(2));
                }
                String lower = vline.toLowerCase(Locale.ROOT);
                is10BitOrHdr = lower.contains("10le") || lower.contains("10be") || lower.contains("p010")
                        || lower.contains("bt2020") || lower.contains("smpte2084") || lower.contains("arib-std-b67");
            }
        }
        double durationSec = parseDurationSeconds(ffmpegOutput);
        return new MediaInfo(vcodec, acodec, width, height, durationSec, is10BitOrHdr);
    }

    public static double parseDurationSeconds(String ffmpegOutput) {
        if (ffmpegOutput == null || ffmpegOutput.isBlank()) {
            return 0.0;
        }
        Matcher m = DURATION_PATTERN.matcher(ffmpegOutput);
        if (!m.find()) {
            return 0.0;
        }
        try {
            int h = Integer.parseInt(m.group(1));
            int min = Integer.parseInt(m.group(2));
            double s = Double.parseDouble(m.group(3));
            return h * 3600.0 + min * 60.0 + s;
        } catch (NumberFormatException e) {
            return 0.0;
        }
    }

    public static String parseVideoCodec(String ffmpegOutput) {
        if (ffmpegOutput == null || ffmpegOutput.isBlank()) {
            return null;
        }
        Matcher m = VIDEO_CODEC_PATTERN.matcher(ffmpegOutput);
        return m.find() ? m.group(1).toLowerCase() : null;
    }

    public static String parseAudioCodec(String ffmpegOutput) {
        if (ffmpegOutput == null || ffmpegOutput.isBlank()) {
            return null;
        }
        Matcher m = AUDIO_CODEC_PATTERN.matcher(ffmpegOutput);
        return m.find() ? m.group(1).toLowerCase() : null;
    }

    private static Path findOutput(Path dir) throws IOException {
        try (Stream<Path> files = Files.list(dir)) {
            return files.filter(Files::isRegularFile)
                    .filter(p -> {
                        String n = p.getFileName().toString().toLowerCase();
                        return !n.endsWith(".part") && !n.endsWith(".ytdl") && !n.endsWith(".json")
                                && !n.contains(".part-frag") && !n.endsWith(".temp");
                    })
                    .max(Comparator.comparingLong(p -> p.toFile().length()))
                    .orElse(null);
        }
    }

    // ---------------------------------------------------------------- command building

    List<String> baseCommand() {
        List<String> cmd = new ArrayList<>();
        cmd.add(props.ytDlpPath());
        cmd.addAll(List.of(
                "--ignore-config", "--no-playlist", "--playlist-items", "1",
                "--user-agent",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                "--socket-timeout", "20", "--retries", "3", "--fragment-retries", "5",
                "--extractor-retries", "2"));
        if (jsRuntime != null && !jsRuntime.isBlank()) {
            cmd.add("--js-runtimes");
            cmd.add(jsRuntime);
        }
        if (!props.proxy().isBlank()) {
            cmd.add("--proxy");
            cmd.add(props.proxy());
        }
        if (!props.cookiesFile().isBlank() && Files.isRegularFile(Path.of(props.cookiesFile()))) {
            cmd.add("--cookies");
            cmd.add(props.cookiesFile());
        } else if (!props.cookiesFromBrowser().isBlank()) {
            cmd.add("--cookies-from-browser");
            cmd.add(props.cookiesFromBrowser());
        }
        if (!props.ffmpegLocation().isBlank()) {
            cmd.add("--ffmpeg-location");
            cmd.add(props.ffmpegLocation());
        }
        return cmd;
    }

    public List<String> formatArgs(Platform platform, Quality quality) {
        return formatArgs(platform, quality, null, false);
    }

    public List<String> formatArgs(Platform platform, Quality quality, String overrideMergeFormat) {
        return formatArgs(platform, quality, overrideMergeFormat, false);
    }

    public List<String> formatArgs(Platform platform, Quality quality, String overrideMergeFormat,
            boolean originalCodec) {
        List<String> args = new ArrayList<>();
        if (quality.isAudio()) {
            if (ffmpegAvailable) {
                args.addAll(List.of("-f", "ba/b", "-x", "--audio-format", "mp3", "--audio-quality", "0"));
            } else {
                args.addAll(List.of("-f", "ba[ext=m4a]/ba/b"));
            }
            return args;
        }
        if (!ffmpegAvailable) {
            String cap = quality.height() > 0 ? "[height<=" + quality.height() + "]" : "";
            String fmt = platform == Platform.FACEBOOK && quality.height() == 0
                    ? "hd/sd/b[ext=mp4]/b"
                    : "b[ext=mp4]" + cap + "/b" + cap + "/b";
            String sort = quality.height() > 0
                    ? "res:" + quality.height() + ",fps,vcodec:h264,tbr"
                    : "res,fps,vcodec:h264,tbr";
            args.addAll(List.of("-f", fmt, "-S", sort));
            return args;
        }

        // Always select the true highest resolution and highest frame rate (e.g. 1080p60/4K60/8K60).
        // For YouTube compatible mode, prefer native H.264 / VP9 SDR streams first to minimize or
        // eliminate transcoding while keeping full resolution & FPS.
        String selector;
        String sort;
        boolean ytCompat = platform == Platform.YOUTUBE && !originalCodec;
        if (quality.height() > 0) {
            int h = quality.height();
            selector = platform == Platform.YOUTUBE
                    ? "bv*[height<=" + h + "]+ba/bv*[width<=" + h + "]+ba/b[height<=" + h + "]/b"
                    : "bv*[height<=" + h + "]+ba/b[height<=" + h + "]/b";
            sort = ytCompat
                    ? "res:" + h + ",fps,vcodec:h264,hdr:sdr,acodec:m4a,tbr"
                    : "res:" + h + ",fps,tbr,vcodec:h264,acodec:m4a";
        } else {
            selector = "bv*+ba/b";
            sort = ytCompat
                    ? "res,fps,vcodec:h264,hdr:sdr,acodec:m4a,tbr"
                    : "res,fps,tbr,vcodec:h264,acodec:m4a";
        }

        String mergeFormat = (overrideMergeFormat != null && !overrideMergeFormat.isBlank())
                ? overrideMergeFormat
                : "mp4";
        args.addAll(List.of("-f", selector, "-S", sort, "--merge-output-format", mergeFormat));
        return args;
    }

    // ---------------------------------------------------------------- helpers

    private void ensureAvailable() {
        if (ytDlpVersion == null) {
            detectTools();
        }
        if (ytDlpVersion == null) {
            throw new ApiException(503, ErrorCode.YTDLP_MISSING,
                    "Máy chủ chưa cài yt-dlp nên chưa tải được video. Hãy cài đặt yt-dlp (pip install -U yt-dlp) "
                            + "hoặc cấu hình downloader.yt-dlp-path rồi thử lại.");
        }
    }

    private static void applyEnv(ProcessBuilder pb) {
        pb.environment().put("PYTHONIOENCODING", "utf-8");
        pb.environment().put("PYTHONUTF8", "1");
    }

    static void destroyTree(Process process) {
        try {
            process.descendants().forEach(ProcessHandle::destroyForcibly);
        } catch (Exception ignored) {
            // best effort
        }
        process.destroyForcibly();
    }

    private static String runQuick(List<String> cmd) {
        try {
            ProcessBuilder pb = new ProcessBuilder(cmd);
            pb.redirectErrorStream(true);
            applyEnv(pb);
            Process p = pb.start();
            p.getOutputStream().close();
            CompletableFuture<String> out = CompletableFuture.supplyAsync(() -> readAll(p.getInputStream()));
            if (!p.waitFor(15, TimeUnit.SECONDS)) {
                destroyTree(p);
                return null;
            }
            if (p.exitValue() != 0) {
                return null;
            }
            String text = out.get(2, TimeUnit.SECONDS).trim();
            String first = text.isEmpty() ? "" : text.split("\\R")[0].trim();
            return first.isEmpty() ? "unknown" : first;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    private static String readAll(InputStream in) {
        try (in) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    private static String text(JsonNode node, String field) {
        if (node == null) {
            return null;
        }
        JsonNode v = node.get(field);
        if (v == null || v.isNull()) {
            return null;
        }
        String s = v.asText();
        return s.isBlank() ? null : s;
    }

    private static Long longOrNull(JsonNode node, String field) {
        JsonNode v = node.get(field);
        return v != null && v.isNumber() && v.asLong() > 0 ? v.asLong() : null;
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v;
            }
        }
        return null;
    }

    private static String clean(String v) {
        if (v == null) {
            return null;
        }
        String s = v.trim();
        if (s.isEmpty() || s.equalsIgnoreCase("NA") || s.toLowerCase().startsWith("unknown")) {
            return null;
        }
        return s;
    }

    /** yt-dlp ran but failed; the message is already user-facing. */
    public static class DownloadFailedException extends IOException {
        private final String code;

        public DownloadFailedException(String message) {
            this(ErrorCode.PROCESSING_FAILED, message);
        }

        public DownloadFailedException(String code, String message) {
            super(message);
            this.code = code != null ? code : ErrorCode.PROCESSING_FAILED;
        }

        public String code() {
            return code;
        }
    }

    private static final class MergeContainerException extends IOException {
        MergeContainerException(String message) {
            super(message);
        }
    }
}
