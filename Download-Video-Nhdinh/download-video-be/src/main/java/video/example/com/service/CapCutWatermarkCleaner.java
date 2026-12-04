package video.example.com.service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Automatically detects static or jumping corner watermarks (CapCut logo + optional user ID)
 * using temporal edge-persistence across sampled grayscale frames, then generates tight,
 * time-scoped {@code ffmpeg delogo} filters so clean templates stay untouched.
 */
@Service
public class CapCutWatermarkCleaner {

    private static final Logger log = LoggerFactory.getLogger(CapCutWatermarkCleaner.class);

    private static final Pattern DIM_PATTERN = Pattern.compile("Stream #\\S+.*?: Video:.*?(\\d{2,5})x(\\d{2,5})");
    private static final Pattern DUR_PATTERN = Pattern.compile("Duration:\\s*(\\d+):(\\d+):(\\d+(?:\\.\\d+)?)");

    private final YtDlpService ytDlpService;

    public record WatermarkRegion(int x, int y, int width, int height, double startSec, double endSec) {
        public String toDelogoFilter() {
            return String.format(Locale.ROOT,
                    "delogo=x=%d:y=%d:w=%d:h=%d:enable='between(t,%.2f,%.2f)'",
                    x, y, width, height, startSec, endSec);
        }
    }

    private record VideoMeta(int width, int height, double durationSec) {
    }

    private record CornerRoi(String name, int x0, int y0, int rw, int rh) {
    }

    public CapCutWatermarkCleaner(YtDlpService ytDlpService) {
        this.ytDlpService = ytDlpService;
    }

    /**
     * Detects corner watermark regions and their active time ranges in {@code videoFile}.
     * Returns an empty list if no persistent corner watermark is found.
     */
    public List<WatermarkRegion> detect(Path videoFile) {
        return detect(videoFile, p -> {
        });
    }

    public List<WatermarkRegion> detect(Path videoFile, Consumer<Process> processSink) {
        Consumer<Process> sink = processSink != null ? processSink : p -> {
        };
        try {
            VideoMeta meta = probeMeta(videoFile, sink);
            if (meta == null || meta.width() < 160 || meta.height() < 160 || meta.durationSec() < 2.0) {
                return List.of();
            }

            int anaW = Math.min(640, meta.width()) & ~1;
            int anaH = Math.max(2, (int) Math.round(meta.height() * (anaW / (double) meta.width()))) & ~1;
            double sampleFps = meta.durationSec() <= 45.0 ? 2.0
                    : Math.max(0.5, 90.0 / meta.durationSec());

            List<byte[]> frames = extractGrayFrames(videoFile, anaW, anaH, sampleFps, sink);
            if (frames.size() < 4) {
                return List.of();
            }

            boolean landscape = anaW >= anaH;
            int roiW = Math.max(40, (int) Math.round(anaW * (landscape ? 0.25 : 0.36)));
            int roiH = Math.max(28, (int) Math.round(anaH * (landscape ? 0.17 : 0.14)));
            List<CornerRoi> rois = List.of(
                    new CornerRoi("TR", anaW - roiW, 0, roiW, roiH),
                    new CornerRoi("BL", 0, anaH - roiH, roiW, roiH),
                    new CornerRoi("TL", 0, 0, roiW, roiH),
                    new CornerRoi("BR", anaW - roiW, anaH - roiH, roiW, roiH));

            double scaleX = meta.width() / (double) anaW;
            double scaleY = meta.height() / (double) anaH;
            List<WatermarkRegion> results = detectAcrossCorners(
                    frames, anaW, anaH, rois, sampleFps,
                    meta.width(), meta.height(), meta.durationSec(), scaleX, scaleY);

            if (!results.isEmpty()) {
                log.info("Detected {} CapCut watermark region(s) in {}: {}",
                        results.size(), videoFile.getFileName(), results);
            }
            return results;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return List.of();
        } catch (Exception e) {
            log.warn("Watermark detection skipped for {}: {}", videoFile.getFileName(), e.getMessage());
            return List.of();
        }
    }

    private List<WatermarkRegion> detectAcrossCorners(
            List<byte[]> frames, int anaW, int anaH, List<CornerRoi> rois,
            double sampleFps, int origW, int origH, double durationSec,
            double scaleX, double scaleY) {

        int n = frames.size();
        int win = Math.min(5, n);
        int numWins = n - win + 1;
        int numCorners = rois.size();

        int minPixels = Math.max(28, (int) Math.round(38 * (anaW / 640.0) * (anaW / 640.0)));
        int minBoxW = Math.max(24, (int) Math.round(38 * (anaW / 640.0)));
        int minBoxH = Math.max(8, (int) Math.round(10 * (anaH / 360.0)));

        boolean[][][] cornerWinMasks = new boolean[numCorners][numWins][];
        int[][] cornerWinScores = new int[numCorners][numWins];

        for (int c = 0; c < numCorners; c++) {
            CornerRoi roi = rois.get(c);
            int rw = roi.rw();
            int rh = roi.rh();
            int pixels = rw * rh;

            short[][] grads = new short[n][pixels];
            short[][] lums = new short[n][pixels];

            for (int f = 0; f < n; f++) {
                byte[] img = frames.get(f);
                short[] gArr = grads[f];
                short[] lArr = lums[f];
                for (int ly = 1; ly < rh - 1; ly++) {
                    int y = roi.y0() + ly;
                    int rowOff = y * anaW;
                    int outOff = ly * rw;
                    for (int lx = 1; lx < rw - 1; lx++) {
                        int x = roi.x0() + lx;
                        int idx = rowOff + x;
                        int lum = img[idx] & 0xFF;
                        int gx = Math.abs((img[idx + 1] & 0xFF) - (img[idx - 1] & 0xFF));
                        int gy = Math.abs((img[idx + anaW] & 0xFF) - (img[idx - anaW] & 0xFF));
                        gArr[outOff + lx] = (short) (gx + gy);
                        lArr[outOff + lx] = (short) lum;
                    }
                }
            }

            for (int w = 0; w < numWins; w++) {
                boolean[] mask = new boolean[pixels];
                int count = 0;
                int minX = rw, maxX = -1, minY = rh, maxY = -1;

                for (int ly = 1; ly < rh - 1; ly++) {
                    int rowOff = ly * rw;
                    for (int lx = 1; lx < rw - 1; lx++) {
                        int p = rowOff + lx;
                        int minG = Integer.MAX_VALUE;
                        int minL = Integer.MAX_VALUE;
                        for (int k = 0; k < win; k++) {
                            int g = grads[w + k][p];
                            int l = lums[w + k][p];
                            if (g < minG) minG = g;
                            if (l < minL) minL = l;
                        }
                        if (minG >= 45 && minL >= 115) {
                            mask[p] = true;
                            count++;
                            if (lx < minX) minX = lx;
                            if (lx > maxX) maxX = lx;
                            if (ly < minY) minY = ly;
                            if (ly > maxY) maxY = ly;
                        }
                    }
                }

                if (count >= minPixels && maxX > minX && maxY > minY) {
                    int bw = maxX - minX + 1;
                    int bh = maxY - minY + 1;
                    double areaRatio = (bw * (double) bh) / (rw * (double) rh);
                    if (bw >= minBoxW && bh >= minBoxH
                            && bw <= (int) (rw * 0.88) && bh <= (int) (rh * 0.82)
                            && areaRatio < 0.72) {
                        cornerWinMasks[c][w] = mask;
                        cornerWinScores[c][w] = count;
                    }
                }
            }
        }

        // CapCut only renders one corner watermark at a time: pick the single winning corner per window.
        int[] winWinner = new int[numWins];
        for (int w = 0; w < numWins; w++) {
            int bestCorner = -1;
            int bestScore = 0;
            for (int c = 0; c < numCorners; c++) {
                if (cornerWinScores[c][w] > bestScore) {
                    bestScore = cornerWinScores[c][w];
                    bestCorner = c;
                }
            }
            winWinner[w] = bestCorner;
        }

        // Assign each frame to at most one corner (highest-scoring winning window covering that frame).
        int[] frameCorner = new int[n];
        int[] frameScore = new int[n];
        java.util.Arrays.fill(frameCorner, -1);
        for (int w = 0; w < numWins; w++) {
            int c = winWinner[w];
            if (c < 0) continue;
            int sc = cornerWinScores[c][w];
            for (int k = 0; k < win; k++) {
                if (sc > frameScore[w + k]) {
                    frameScore[w + k] = sc;
                    frameCorner[w + k] = c;
                }
            }
        }

        // Bridge short gaps (<= 3s) where no other corner took over (e.g., brief white flash cut).
        int maxBridge = Math.max(2, (int) Math.round(3.0 * sampleFps));
        for (int i = 0; i < n; i++) {
            if (frameCorner[i] >= 0) continue;
            int prev = i - 1;
            int next = i;
            while (next < n && frameCorner[next] < 0) next++;
            if (prev >= 0 && next < n && frameCorner[prev] == frameCorner[next]
                    && (next - i) <= maxBridge) {
                for (int j = i; j < next; j++) {
                    frameCorner[j] = frameCorner[prev];
                }
            }
            i = next - 1;
        }

        // Build one tight WatermarkRegion per contiguous active interval.
        List<WatermarkRegion> out = new ArrayList<>();
        int i = 0;
        while (i < n) {
            int c = frameCorner[i];
            if (c < 0) {
                i++;
                continue;
            }
            int start = i;
            while (i < n && frameCorner[i] == c) {
                i++;
            }
            int end = i - 1;

            CornerRoi roi = rois.get(c);
            int rw = roi.rw();
            int rh = roi.rh();
            int pixels = rw * rh;

            int[] hitCounts = new int[pixels];
            int activeWinCount = 0;
            int wStart = Math.max(0, start);
            int wEnd = Math.min(numWins - 1, end - win + 1);
            for (int w = wStart; w <= wEnd; w++) {
                if (winWinner[w] == c && cornerWinMasks[c][w] != null) {
                    activeWinCount++;
                    boolean[] m = cornerWinMasks[c][w];
                    for (int p = 0; p < pixels; p++) {
                        if (m[p]) hitCounts[p]++;
                    }
                }
            }
            if (activeWinCount == 0) {
                continue;
            }

            int threshold = Math.max(1, (int) Math.ceil(activeWinCount * 0.40));
            int minX = rw, maxX = -1, minY = rh, maxY = -1;
            for (int ly = 1; ly < rh - 1; ly++) {
                int rowOff = ly * rw;
                for (int lx = 1; lx < rw - 1; lx++) {
                    if (hitCounts[rowOff + lx] >= threshold) {
                        if (lx < minX) minX = lx;
                        if (lx > maxX) maxX = lx;
                        if (ly < minY) minY = ly;
                        if (ly > maxY) maxY = ly;
                    }
                }
            }
            if (maxX <= minX || maxY <= minY) {
                continue;
            }

            int padX = Math.max(10, (int) Math.round(origW * 0.01));
            int padY = Math.max(10, (int) Math.round(origH * 0.014));
            int fullX = (int) Math.floor((roi.x0() + minX) * scaleX) - padX;
            int fullY = (int) Math.floor((roi.y0() + minY) * scaleY) - padY;
            int fullMaxX = (int) Math.ceil((roi.x0() + maxX + 1) * scaleX) + padX;
            int fullMaxY = (int) Math.ceil((roi.y0() + maxY + 1) * scaleY) + padY;

            // Clamp strictly inside 1px frame border as required by ffmpeg delogo
            fullX = Math.max(1, Math.min(origW - 6, fullX));
            fullY = Math.max(1, Math.min(origH - 6, fullY));
            fullMaxX = Math.max(fullX + 4, Math.min(origW - 2, fullMaxX));
            fullMaxY = Math.max(fullY + 4, Math.min(origH - 2, fullMaxY));

            double startSec = start <= 1 ? 0.0 : Math.max(0.0, (start / sampleFps) - 0.25);
            double endSec = end >= n - 2 ? durationSec + 1.0 : ((end + 1) / sampleFps) + 0.25;

            out.add(new WatermarkRegion(
                    fullX, fullY, fullMaxX - fullX, fullMaxY - fullY, startSec, endSec));
        }

        return out;
    }

    // ---------------------------------------------------------------- ffmpeg helpers

    private VideoMeta probeMeta(Path file, Consumer<Process> processSink) throws IOException, InterruptedException {
        ProcessBuilder pb = new ProcessBuilder(ytDlpService.ffmpegBin(), "-hide_banner", "-i", file.toString());
        pb.redirectErrorStream(true);
        Process p = pb.start();
        processSink.accept(p);
        p.getOutputStream().close();
        CompletableFuture<String> out = CompletableFuture.supplyAsync(() -> readAllText(p.getInputStream()));
        if (!p.waitFor(10, TimeUnit.SECONDS)) {
            YtDlpService.destroyTree(p);
            return null;
        }
        String text;
        try {
            text = out.get(2, TimeUnit.SECONDS);
        } catch (Exception e) {
            return null;
        }

        Matcher dm = DIM_PATTERN.matcher(text);
        if (!dm.find()) {
            return null;
        }
        int width = Integer.parseInt(dm.group(1));
        int height = Integer.parseInt(dm.group(2));

        double duration = 0;
        Matcher tm = DUR_PATTERN.matcher(text);
        if (tm.find()) {
            duration = Integer.parseInt(tm.group(1)) * 3600.0
                    + Integer.parseInt(tm.group(2)) * 60.0
                    + Double.parseDouble(tm.group(3));
        }
        return new VideoMeta(width, height, duration);
    }

    private List<byte[]> extractGrayFrames(Path file, int w, int h, double fps, Consumer<Process> processSink)
            throws IOException, InterruptedException {
        String vf = String.format(Locale.ROOT, "fps=%.4f,scale=%d:%d,format=gray", fps, w, h);
        ProcessBuilder pb = new ProcessBuilder(
                ytDlpService.ffmpegBin(), "-hide_banner", "-loglevel", "error",
                "-i", file.toString(),
                "-vf", vf,
                "-f", "rawvideo", "-");
        pb.redirectErrorStream(false);
        Process p = pb.start();
        processSink.accept(p);
        p.getOutputStream().close();
        CompletableFuture<String> errDrain = CompletableFuture.supplyAsync(() -> readAllText(p.getErrorStream()));

        int frameBytes = w * h;
        List<byte[]> frames = new ArrayList<>();
        try (InputStream in = p.getInputStream()) {
            while (frames.size() < 120) {
                byte[] buf = in.readNBytes(frameBytes);
                if (buf.length < frameBytes) {
                    break;
                }
                frames.add(buf);
            }
        }
        if (frames.size() >= 120 && p.isAlive()) {
            YtDlpService.destroyTree(p);
        }
        if (!p.waitFor(20, TimeUnit.SECONDS)) {
            YtDlpService.destroyTree(p);
        }
        errDrain.cancel(true);
        return frames;
    }

    private static String readAllText(InputStream in) {
        try (in) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }
}
