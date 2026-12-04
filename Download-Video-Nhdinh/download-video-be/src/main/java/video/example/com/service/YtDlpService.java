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
import java.util.List;
import java.util.Map;
import java.util.OptionalInt;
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
    private static final long PROBE_CACHE_MS = 10 * 60 * 1000L;
    private static final int PROBE_CACHE_MAX = 300;

    private final DownloaderProperties props;
    private final ObjectMapper mapper;
    private final Map<String, CachedInfo> probeCache = new ConcurrentHashMap<>();

    private volatile String ytDlpVersion;
    private volatile boolean ffmpegAvailable;
    private volatile String h264Encoder = "libx264";

    private record CachedInfo(VideoInfo info, long at) {
    }

    public YtDlpService(DownloaderProperties props, ObjectMapper mapper) {
        this.props = props;
        this.mapper = mapper;
    }

    @PostConstruct
    synchronized void detectTools() {
        ytDlpVersion = runQuick(List.of(props.ytDlpPath(), "--version"));
        ffmpegAvailable = runQuick(List.of(ffmpegBin(), "-version")) != null;
        if (ytDlpVersion == null) {
            log.error("yt-dlp was not found at '{}'. Install it (pip install -U yt-dlp) or set downloader.yt-dlp-path.",
                    props.ytDlpPath());
        } else {
            log.info("yt-dlp {} ready", ytDlpVersion);
        }
        if (!ffmpegAvailable) {
            log.warn("ffmpeg not found: downloads fall back to single-file formats and MP3 conversion is off.");
        } else {
            h264Encoder = detectFastestH264Encoder();
            log.info("H.264 encoder ready: {}", h264Encoder);
        }
        if (!props.cookiesFile().isBlank() && !Files.isRegularFile(Path.of(props.cookiesFile()))) {
            log.warn("Cookies file '{}' does not exist and will be ignored.", props.cookiesFile());
        }
    }

    private String detectFastestH264Encoder() {
        for (String candidate : List.of("h264_nvenc", "h264_amf", "h264_qsv")) {
            String ok = runQuick(List.of(
                    ffmpegBin(), "-hide_banner", "-loglevel", "error",
                    "-f", "lavfi", "-i", "color=c=black:s=160x90:d=0.1",
                    "-c:v", candidate, "-pix_fmt", "yuv420p", "-f", "null", "-"));
            if (ok != null) {
                return candidate;
            }
        }
        return "libx264";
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

    // ---------------------------------------------------------------- preview

    public VideoInfo probe(Platform platform, String url) {
        ensureAvailable();
        String cacheKey = platform.id() + "|" + url;
        CachedInfo cached = probeCache.get(cacheKey);
        if (cached != null && System.currentTimeMillis() - cached.at() < PROBE_CACHE_MS) {
            return cached.info();
        }

        List<String> cmd = baseCommand();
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
                throw new ApiException(504, "Nền tảng phản hồi quá chậm. Hãy thử lại.");
            }
            String out = stdout.get(5, TimeUnit.SECONDS);
            String err = stderr.get(5, TimeUnit.SECONDS);
            if (process.exitValue() != 0 || out.isBlank()) {
                log.warn("Preview failed for {}: {}", UrlSafety.redactForLog(url), ErrorTranslator.lastErrorLine(err));
                throw new ApiException(422, ErrorTranslator.translate(err));
            }
            VideoInfo info = toVideoInfo(platform, mapper.readTree(out));
            pruneProbeCache();
            probeCache.put(cacheKey, new CachedInfo(info, System.currentTimeMillis()));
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
        boolean audio = false;
        double maxFps = node.path("fps").isNumber() ? node.path("fps").asDouble(0) : 0;
        int bestH = 0;
        int bestW = 0;
        int bestScore = 0;
        for (JsonNode f : node.path("formats")) {
            String vcodec = text(f, "vcodec");
            String acodec = text(f, "acodec");
            int h = f.path("height").asInt(0);
            int w = f.path("width").asInt(0);
            if (h >= 144 && !"none".equals(vcodec)) {
                int bucket = platform == Platform.YOUTUBE
                        ? snapDownHeight(w > 0 ? Math.min(w, h) : h)
                        : normaliseHeight(h);
                if (bucket >= 144) {
                    heights.add(bucket);
                }
                int score = platform == Platform.YOUTUBE ? (w > 0 ? Math.min(w, h) : h) : h;
                if (score > bestScore) {
                    bestScore = score;
                    bestH = h;
                    bestW = w;
                }
                if (f.path("fps").isNumber()) {
                    maxFps = Math.max(maxFps, f.path("fps").asDouble(0));
                }
            }
            if (acodec != null && !"none".equals(acodec)) {
                audio = true;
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

        Long size = longOrNull(node, "filesize");
        if (size == null) {
            size = longOrNull(node, "filesize_approx");
        }
        if (size == null && node.path("requested_formats").isArray()) {
            long sum = 0;
            for (JsonNode f : node.path("requested_formats")) {
                Long s = longOrNull(f, "filesize");
                if (s == null) {
                    s = longOrNull(f, "filesize_approx");
                }
                if (s != null) {
                    sum += s;
                }
            }
            size = sum > 0 ? sum : null;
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
                firstNonBlank(text(node, "webpage_url"), text(root, "webpage_url")));
    }

    /** Snaps odd heights (e.g. 1012 on a vertical clip) to the nearest common label. */
    private static int normaliseHeight(int h) {
        int[] steps = { 2160, 1440, 1080, 720, 480, 360, 240, 144 };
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
        int[] steps = { 2160, 1440, 1080, 720, 480, 360, 240, 144 };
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
        ensureAvailable();
        if (platform == Platform.YOUTUBE && !ffmpegAvailable) {
            throw new ApiException(503,
                    "Máy chủ chưa cài FFmpeg nên chưa thể ghép luồng hình ảnh và âm thanh chất lượng cao từ YouTube. "
                            + "Hãy cài FFmpeg vào PATH hoặc cấu hình downloader.ffmpeg-location rồi thử lại.");
        }
        Files.createDirectories(dir);

        try {
            return runYtDlpDownload(platform, url, quality, dir, listener, processSink, null);
        } catch (MergeContainerException muxErr) {
            // Direct MP4 stream-copy remux failed on an unusual codec pair: retry lossless MKV remux first
            log.warn("Direct MP4 remux failed for {} ({}), retrying lossless MKV merge",
                    UrlSafety.redactForLog(url), muxErr.getMessage());
            cleanDirTempFiles(dir);
            return runYtDlpDownload(platform, url, quality, dir, listener, processSink, "mkv");
        }
    }

    private Path runYtDlpDownload(Platform platform, String url, Quality quality, Path dir, DownloadListener listener,
            Consumer<Process> processSink, String overrideMergeFormat) throws IOException, InterruptedException {
        List<String> cmd = baseCommand();
        cmd.addAll(formatArgs(platform, quality, overrideMergeFormat));
        cmd.addAll(List.of(
                "--newline", "--no-simulate", "--progress", "--no-mtime", "--windows-filenames",
                "--concurrent-fragments", "4",
                "--max-filesize", props.maxFilesize(),
                "--print", "before_dl:" + FMT + "%(format_id)s",
                "--print", "after_move:" + FILE + "%(filepath)s",
                "--progress-template",
                "download:" + PROG + "%(info.format_id)s|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
                "-P", dir.toString(),
                "-o", "%(title).80B [%(id)s].%(ext)s",
                "--", url));

        ProcessBuilder pb = new ProcessBuilder(cmd);
        pb.redirectErrorStream(true);
        applyEnv(pb);
        Process process = pb.start();
        process.getOutputStream().close();
        processSink.accept(process);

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
            throw new DownloadFailedException(ErrorTranslator.translate(output));
        }

        Path file = reported != null && Files.isRegularFile(reported) ? reported : findOutput(dir);
        if (file == null) {
            log.warn("yt-dlp finished without a file for {}: {}", UrlSafety.redactForLog(url), ErrorTranslator.lastErrorLine(output));
            throw new DownloadFailedException(output.toLowerCase().contains("max-filesize")
                    ? ErrorTranslator.translate("max-filesize")
                    : ErrorTranslator.GENERIC);
        }

        // Preserve original source quality on YouTube (lossless FFmpeg stream-copy merge without re-encoding).
        // Keep existing H.264 compatibility transcoding unchanged for TikTok, Facebook, Instagram, CapCut.
        if (platform != Platform.YOUTUBE && !quality.isAudio() && ffmpegAvailable) {
            file = ensureH264Compatible(file, listener, processSink);
        }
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

    private record StreamCodecs(String video, String audio) {
    }

    /**
     * Checks the finished video stream codec; if it is not H.264 (e.g. AV1/VP9/HEVC which Windows
     * Media Player and older players cannot decode), transcodes to H.264/AAC MP4 while preserving
     * exact native frame rate (60fps / VFR passthrough).
     */
    public Path ensureH264Compatible(Path file, DownloadListener listener, Consumer<Process> processSink)
            throws IOException, InterruptedException {
        StreamCodecs codecs = detectStreamCodecs(file);
        if (codecs.video() == null || "h264".equalsIgnoreCase(codecs.video())) {
            return file;
        }
        return transcodeToH264(file, null, codecs, listener, processSink);
    }

    public Path transcodeToH264(Path file, String extraVideoFilter, DownloadListener listener,
            Consumer<Process> processSink) throws IOException, InterruptedException {
        StreamCodecs codecs = detectStreamCodecs(file);
        return transcodeToH264(file, extraVideoFilter, codecs, listener, processSink);
    }

    private Path transcodeToH264(Path file, String extraVideoFilter, StreamCodecs codecs,
            DownloadListener listener, Consumer<Process> processSink) throws IOException, InterruptedException {
        log.info("Transcoding {} ({}) to H.264 via {} (filter={}, native FPS passthrough)",
                file.getFileName(), codecs.video(), h264Encoder,
                extraVideoFilter != null ? "delogo" : "none");
        if (extraVideoFilter == null) {
            listener.onStage("transcoding");
        }

        String origName = file.getFileName().toString();
        String baseName = origName.contains(".") ? origName.substring(0, origName.lastIndexOf('.')) : origName;
        Path out = file.resolveSibling(baseName + ".h264.mp4");
        boolean copyAudio = "aac".equalsIgnoreCase(codecs.audio());

        boolean ok = runH264Transcode(h264Encoder, file, out, extraVideoFilter, copyAudio, processSink);
        if (!ok && !"libx264".equals(h264Encoder)) {
            log.warn("Hardware encoder {} failed for {}; falling back to libx264", h264Encoder, file.getFileName());
            Files.deleteIfExists(out);
            ok = runH264Transcode("libx264", file, out, extraVideoFilter, copyAudio, processSink);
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
            Consumer<Process> processSink) throws IOException, InterruptedException {
        String vf = (extraVideoFilter != null && !extraVideoFilter.isBlank())
                ? extraVideoFilter + ",scale=trunc(iw/2)*2:trunc(ih/2)*2"
                : "scale=trunc(iw/2)*2:trunc(ih/2)*2";
        List<String> ffCmd = new ArrayList<>(List.of(
                ffmpegBin(), "-y", "-hide_banner", "-loglevel", "error",
                "-i", in.toString(),
                "-vf", vf));
        switch (encoder) {
            case "h264_nvenc" -> ffCmd.addAll(List.of(
                    "-c:v", "h264_nvenc", "-preset", "p4", "-cq", "20", "-profile:v", "high"));
            case "h264_amf" -> ffCmd.addAll(List.of(
                    "-c:v", "h264_amf", "-quality", "balanced", "-qp_i", "20", "-qp_p", "20"));
            case "h264_qsv" -> ffCmd.addAll(List.of(
                    "-c:v", "h264_qsv", "-global_quality", "20"));
            default -> ffCmd.addAll(List.of(
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-profile:v", "high"));
        }
        ffCmd.addAll(List.of("-pix_fmt", "yuv420p", "-fps_mode", "passthrough"));
        if (copyAudio) {
            ffCmd.addAll(List.of("-c:a", "copy"));
        } else {
            ffCmd.addAll(List.of("-c:a", "aac", "-b:a", "192k"));
        }
        ffCmd.addAll(List.of("-movflags", "+faststart", out.toString()));

        ProcessBuilder pb = new ProcessBuilder(ffCmd);
        pb.redirectErrorStream(true);
        applyEnv(pb);
        Process ff = pb.start();
        ff.getOutputStream().close();
        processSink.accept(ff);

        String errOut = readAll(ff.getInputStream());
        int exit = ff.waitFor();
        if (exit != 0) {
            log.warn("H.264 transcode via {} exited {}: {}", encoder, exit, errOut);
            return false;
        }
        return true;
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

    private StreamCodecs detectStreamCodecs(Path file) {
        try {
            ProcessBuilder pb = new ProcessBuilder(ffmpegBin(), "-hide_banner", "-i", file.toString());
            pb.redirectErrorStream(true);
            applyEnv(pb);
            Process p = pb.start();
            p.getOutputStream().close();
            CompletableFuture<String> out = CompletableFuture.supplyAsync(() -> readAll(p.getInputStream()));
            if (!p.waitFor(10, TimeUnit.SECONDS)) {
                destroyTree(p);
                return new StreamCodecs(null, null);
            }
            String text = out.get(2, TimeUnit.SECONDS);
            return new StreamCodecs(parseVideoCodec(text), parseAudioCodec(text));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new StreamCodecs(null, null);
        } catch (Exception e) {
            return new StreamCodecs(null, null);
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
        return formatArgs(platform, quality, null);
    }

    public List<String> formatArgs(Platform platform, Quality quality, String overrideMergeFormat) {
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

        // Always select the true highest resolution and highest frame rate (e.g. 1080p60/4K60/120fps)
        // across all platforms. For YouTube, preserve exact source quality via direct FFmpeg remux
        // without re-encoding; for other platforms, ensureH264Compatible runs post-download.
        String selector;
        String sort;
        if (quality.height() > 0) {
            int h = quality.height();
            selector = platform == Platform.YOUTUBE
                    ? "bv*[height<=" + h + "][width>=height]+ba/bv*[width<=" + h + "][height>width]+ba/bv*[height<="
                            + h + "]+ba/b[height<=" + h + "]/b"
                    : "bv*[height<=" + h + "]+ba/b[height<=" + h + "]/b";
            sort = "res:" + h + ",fps,tbr,vcodec:h264,acodec:m4a";
        } else {
            selector = "bv*+ba/b";
            sort = "res,fps,tbr,vcodec:h264,acodec:m4a";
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
            throw new ApiException(503,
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
        public DownloadFailedException(String message) {
            super(message);
        }
    }

    private static final class MergeContainerException extends IOException {
        MergeContainerException(String message) {
            super(message);
        }
    }
}
