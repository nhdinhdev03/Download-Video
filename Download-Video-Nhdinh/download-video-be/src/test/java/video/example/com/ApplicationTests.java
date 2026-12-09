package video.example.com;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;

import com.fasterxml.jackson.databind.ObjectMapper;

import video.example.com.config.AiAssistantProperties;
import video.example.com.config.AnalyticsProperties;
import video.example.com.controller.ApiExceptionHandler;
import video.example.com.controller.VideoController;
import video.example.com.model.ApiException;
import video.example.com.model.ErrorCode;
import video.example.com.model.Platform;
import video.example.com.model.Quality;
import video.example.com.service.AdminAuthService;
import video.example.com.service.AiAssistantService;
import video.example.com.service.AiProviderClient;
import video.example.com.service.AnalyticsService;
import video.example.com.service.CapCutService;
import video.example.com.service.CapCutWatermarkCleaner;
import video.example.com.service.ErrorTranslator;
import video.example.com.service.UrlSafety;
import video.example.com.service.YtDlpService;

@SpringBootTest(classes = Application.class)
class ApplicationTests {

    @Autowired
    private YtDlpService ytDlpService;

    @Autowired
    private CapCutService capCutService;

    @Test
    void contextLoads() {
    }

    @Test
    void detectsSupportedPlatforms() {
        assertEquals(Platform.TIKTOK, Platform.detect("https://www.tiktok.com/@u/video/123").orElseThrow());
        assertEquals(Platform.TIKTOK, Platform.detect("https://vt.tiktok.com/ZS123/").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://www.facebook.com/watch?v=123").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://www.facebook.com/share/r/abc123/").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://www.facebook.com/share/v/1FERcpgDrc/").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://fb.watch/abc123/").orElseThrow());
        assertEquals(Platform.FACEBOOK, Platform.detect("https://m.facebook.com/reel/123").orElseThrow());
        assertEquals(Platform.INSTAGRAM, Platform.detect("https://www.instagram.com/reel/Cx123/").orElseThrow());
        assertEquals(Platform.INSTAGRAM, Platform.detect("https://www.instagram.com/reels/Cx123/").orElseThrow());
        assertEquals(Platform.INSTAGRAM, Platform.detect("https://www.instagram.com/p/Cx123/").orElseThrow());
        assertEquals(Platform.INSTAGRAM, Platform.detect("https://instagr.am/p/Cx123/").orElseThrow());
        assertEquals(Platform.CAPCUT, Platform.detect("https://www.capcut.com/tv2/ZSsgNg1gc/").orElseThrow());
        assertEquals(Platform.CAPCUT, Platform.detect("https://www.capcut.com/template-detail/7666341523335777552").orElseThrow());
        assertEquals("7666341523335777552", CapCutService.extractTemplateId(
                "https://www.capcut.com/template-detail/7666341523335777552?template_id=7666341523335777552"));
        assertTrue(Platform.detect("https://example.com/video").isEmpty());
    }

    @Test
    void parsesQualityValues() {
        assertEquals(Quality.BEST, Quality.parse("best"));
        assertEquals(Quality.BEST, Quality.parse(""));
        assertEquals(Quality.P1080, Quality.parse("1080p"));
        assertEquals(Quality.P720, Quality.parse("720"));
        assertEquals(Quality.AUDIO, Quality.parse("mp3"));
        assertEquals(Quality.AUDIO, Quality.parse("audio"));
    }

    @Test
    void parsesVideoAndAudioCodecsFromFfmpegOutput() {
        assertEquals("h264", YtDlpService.parseVideoCodec(
                "  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p, 1280x720"));
        assertEquals("av1", YtDlpService.parseVideoCodec(
                "  Stream #0:0[0x1](und): Video: av1 (Main) (av01 / 0x31307661), yuv420p, 1920x1080"));
        assertEquals("hevc", YtDlpService.parseVideoCodec(
                "  Stream #0:0(und): Video: hevc (Main), yuv420p, 1080x1920"));
        assertEquals("aac", YtDlpService.parseAudioCodec(
                "  Stream #0:1[0x2](und): Audio: aac (HE-AAC) (mp4a / 0x6134706D), 44100 Hz, stereo"));
        assertEquals("opus", YtDlpService.parseAudioCodec(
                "  Stream #0:1(eng): Audio: opus, 48000 Hz, stereo"));
    }

    @Test
    void formatArgsPrioritizeMaxResolutionAndFpsAcrossAllPlatforms() {
        for (Platform p : Platform.values()) {
            String best = String.join(" ", ytDlpService.formatArgs(p, Quality.BEST));
            assertTrue(best.contains("bv*+ba/b"), "Expected full DASH selector for " + p + ": " + best);
            if (p == Platform.YOUTUBE) {
                assertTrue(best.contains("res,fps,vcodec:h264,hdr:sdr,acodec:m4a,tbr"),
                        "Expected YouTube compatible sort order: " + best);
                String orig = String.join(" ", ytDlpService.formatArgs(p, Quality.BEST, null, true));
                assertTrue(orig.contains("res,fps,tbr,vcodec:h264"),
                        "Expected YouTube original sort order: " + orig);
            } else {
                assertTrue(best.contains("res,fps,tbr,vcodec:h264"), "Expected res,fps,tbr priority for " + p + ": " + best);
            }
        }

        String fb1080 = String.join(" ", ytDlpService.formatArgs(Platform.FACEBOOK, Quality.P1080));
        assertTrue(fb1080.contains("res:1080,fps,tbr"), "Expected 1080p max FPS sorting: " + fb1080);
        String yt8k = String.join(" ", ytDlpService.formatArgs(Platform.YOUTUBE, Quality.P4320, null, false));
        assertTrue(yt8k.contains("res:4320,fps,vcodec:h264,hdr:sdr,acodec:m4a,tbr"),
                "Expected YouTube 8K compatible sort: " + yt8k);
        assertTrue(ytDlpService.h264Encoder() != null && !ytDlpService.h264Encoder().isBlank());
        assertTrue(ytDlpService.hevcEncoder() != null && !ytDlpService.hevcEncoder().isBlank());
    }

    @Test
    void formatsWatermarkDelogoFilter() {
        var r = new CapCutWatermarkCleaner.WatermarkRegion(1040, 16, 224, 60, 0.0, 9.75);
        assertEquals("delogo=x=1040:y=16:w=224:h=60:enable='between(t,0.00,9.75)'", r.toDelogoFilter());
    }

    @Test
    void urlSafetyRedactsLogsParsesSizesAndBlocksPrivateTargets() {
        assertEquals("https://www.instagram.com/reel/abc/?<redacted>",
                UrlSafety.redactForLog("https://www.instagram.com/reel/abc/?igsh=secret123&fbclid=xyz"));
        assertEquals("https://www.capcut.com/tv2/ZSsgNg1gc/",
                UrlSafety.redactForLog("https://www.capcut.com/tv2/ZSsgNg1gc/"));

        assertEquals(2L * 1024 * 1024 * 1024, UrlSafety.parseFilesizeBytes("2G", 100L));
        assertEquals(500L * 1024 * 1024, UrlSafety.parseFilesizeBytes("500MB", 100L));
        assertEquals(128L * 1024, UrlSafety.parseFilesizeBytes("128K", 100L));
        assertEquals(999L, UrlSafety.parseFilesizeBytes("invalid", 999L));

        assertThrows(ApiException.class, () -> UrlSafety.validatePublicHttps("http://www.capcut.com/x", null));
        assertThrows(ApiException.class, () -> UrlSafety.validatePublicHttps("https://127.0.0.1/test.png", null));
        assertThrows(ApiException.class, () -> UrlSafety.validatePublicHttps("https://localhost/test.png", null));
        assertThrows(ApiException.class,
                () -> UrlSafety.validatePublicHttps("https://example.com/a.png", List.of("capcut.com")));
    }

    @Test
    void cleansShareCaptionsTrailingPunctuationAndBareLinks() {
        assertEquals("https://vt.tiktok.com/ZS123/",
                VideoController.cleanUrl("Xem nhé https://vt.tiktok.com/ZS123/! hay lắm"));
        assertEquals("https://www.capcut.com/tv2/ZSsgNg1gc/",
                VideoController.cleanUrl("www.capcut.com/tv2/ZSsgNg1gc/"));
        assertEquals("https://fb.watch/abc123/",
                VideoController.cleanUrl("fb.watch/abc123/)."));
    }

    @Test
    void parsesCapCutTemplateDurationInMilliseconds() throws Exception {
        String html = "<script id=\"__MODERN_ROUTER_DATA__\">"
                + "{\"templateId\":\"999\",\"title\":\"Short Clip\","
                + "\"videoUrl\":\"https://v16-vod.capcutvod.com/clip.mp4\","
                + "\"templateDuration\":1000,\"videoWidth\":720,\"videoHeight\":1280}"
                + "</script>";
        var tpl = capCutService.parseTemplateFromHtml(html, "999", "https://www.capcut.com/template-detail/999");
        assertEquals(1.0, tpl.info().duration(), 0.001);
        assertEquals("Short Clip", tpl.info().title());
    }

    @Test
    void clusterDetectorSelectsPortraitWatermarkAndRejectsSparseSceneEdges() {
        int rw = 227;
        int rh = 154;
        int shortSide = 540;
        boolean[] mask = new boolean[rw * rh];

        // Dense compact horizontal CapCut logo in portrait TR ROI: 130x26
        for (int y = 18; y < 44; y += 2) {
            for (int x = 80; x < 210; x += 2) {
                mask[y * rw + x] = true;
            }
        }
        // Sparse diagonal background edge far away (hat rim / scene line)
        for (int i = 0; i < 60; i++) {
            mask[(90 + i) * rw + (10 + i)] = true;
        }

        var cluster = CapCutWatermarkCleaner.findBestWatermarkCluster(mask, rw, rh, shortSide);
        assertTrue(cluster != null, "Expected portrait watermark cluster to be detected");
        assertTrue(cluster.minX() >= 78 && cluster.maxX() <= 212);
        assertTrue(cluster.minY() >= 16 && cluster.maxY() <= 46);
    }

    @Test
    void validatesYouTubeHostsAndVideoPathsStrictly() {
        assertEquals(Platform.YOUTUBE, Platform.detect("https://youtube.com/watch?v=jNQXAC9IVRw").orElseThrow());
        assertEquals(Platform.YOUTUBE, Platform.detect("https://www.youtube.com/watch?v=aqz-KE-bpKQ").orElseThrow());
        assertEquals(Platform.YOUTUBE, Platform.detect("https://m.youtube.com/watch?v=aqz-KE-bpKQ&t=12s").orElseThrow());
        assertEquals(Platform.YOUTUBE, Platform.detect("https://youtu.be/jNQXAC9IVRw?si=abc").orElseThrow());
        assertEquals(Platform.YOUTUBE, Platform.detect("https://www.youtube.com/shorts/abc123XYZ").orElseThrow());

        assertTrue(Platform.isValidYouTubeVideoUrl("https://www.youtube.com/watch?v=jNQXAC9IVRw"));
        assertTrue(Platform.isValidYouTubeVideoUrl("https://m.youtube.com/watch?v=jNQXAC9IVRw"));
        assertTrue(Platform.isValidYouTubeVideoUrl("https://youtu.be/jNQXAC9IVRw"));
        assertTrue(Platform.isValidYouTubeVideoUrl("https://www.youtube.com/shorts/abc123XYZ"));
        assertTrue(Platform.isValidYouTubeVideoUrl("https://www.youtube.com/embed/jNQXAC9IVRw"));
        assertTrue(Platform.isValidYouTubeVideoUrl("https://www.youtube.com/live/abc123XYZ"));

        // Reject spoofed subdomains, non-video homepage, and credentials
        assertFalse(Platform.YOUTUBE.matches("https://evil-youtube.com/watch?v=123"));
        assertFalse(Platform.YOUTUBE.matches("https://sub.youtu.be/abc123"));
        assertFalse(Platform.isValidYouTubeVideoUrl("https://www.youtube.com/"));
        assertFalse(Platform.isValidYouTubeVideoUrl("https://www.youtube.com/watch"));
        assertFalse(Platform.isValidYouTubeVideoUrl("https://user:pass@www.youtube.com/watch?v=123"));
        assertEquals(Quality.P240, Quality.parse("240p"));
        assertEquals(Quality.P144, Quality.parse("144p"));
    }

    @Test
    void youtubeVideoInfoNeverAdvertisesHigherQualityThanSource() throws Exception {
        ObjectMapper mapper = new ObjectMapper();

        // Low-res 240p source must ONLY return [240, 144]
        var lowRes = mapper.readTree("""
                {
                  "id": "jNQXAC9IVRw",
                  "title": "Me at the zoo",
                  "formats": [
                    {"width": 192, "height": 144, "vcodec": "avc1", "acodec": "none", "fps": 15},
                    {"width": 320, "height": 240, "vcodec": "avc1", "acodec": "none", "fps": 15},
                    {"vcodec": "none", "acodec": "opus"}
                  ]
                }
                """);
        var info240 = ytDlpService.toVideoInfo(Platform.YOUTUBE, lowRes);
        assertEquals(List.of(240, 144), info240.qualities());
        assertTrue(info240.audioAvailable());

        // Portrait Short 720x1280 must map to 720p (NOT 1080p/1440p)
        var shortJson = mapper.readTree("""
                {
                  "id": "short01",
                  "title": "Vertical Short",
                  "formats": [
                    {"width": 720, "height": 1280, "vcodec": "vp9", "acodec": "none", "fps": 60},
                    {"vcodec": "none", "acodec": "m4a"}
                  ]
                }
                """);
        var infoShort = ytDlpService.toVideoInfo(Platform.YOUTUBE, shortJson);
        assertEquals(List.of(720), infoShort.qualities());
        assertEquals(60, infoShort.fps());
    }

    @Test
    void sanitizesFilenamesAndTranslatesYouTubeErrors() {
        String dirty = "  Video: Test/Title <2026> *Best* | Full? ".repeat(5) + ".mp4";
        String clean = VideoController.sanitizeDownloadFilename(dirty);
        assertTrue(clean.endsWith(".mp4"));
        assertTrue(clean.length() <= 120);
        assertFalse(clean.matches(".*[<>:\"/\\\\|?*].*"));

        assertTrue(ErrorTranslator.translate("ERROR: This video is private").contains("riêng tư"));
        assertTrue(ErrorTranslator.translate("ERROR: This video is DRM protected").contains("DRM"));
        assertTrue(ErrorTranslator.translate("ERROR: Join this channel to get access to members-only content").contains("hội viên"));
        assertTrue(ErrorTranslator.translate("ERROR: Uploader has not made this video available in your country").contains("khu vực"));
        assertTrue(ErrorTranslator.translate("ERROR: Sign in to confirm your age").contains("độ tuổi"));
        assertTrue(ErrorTranslator.translate("ERROR: ffmpeg not found").contains("FFmpeg"));
    }

    @Test
    void parses8kQualitiesMetadataAndFfmpegProgress() throws Exception {
        assertEquals(Quality.P4320, Quality.parse("4320p"));
        assertEquals(Quality.P4320, Quality.parse("8k"));
        assertEquals(Quality.P2160, Quality.parse("4k"));
        assertEquals(Quality.P1440, Quality.parse("2k"));

        ObjectMapper mapper = new ObjectMapper();
        var eightKJson = mapper.readTree("""
                {
                  "id": "RVm2Debv_Ic",
                  "title": "[8K60P HDR] 8K Anime Sample",
                  "formats": [
                    {"width": 1920, "height": 1080, "vcodec": "avc1.64002a", "acodec": "none", "fps": 60, "dynamic_range": "SDR", "filesize": 40000000},
                    {"width": 3840, "height": 2160, "vcodec": "vp09.00.51", "acodec": "none", "fps": 60, "dynamic_range": "SDR", "filesize": 180000000},
                    {"width": 7680, "height": 4320, "vcodec": "av01.0.17M.10", "acodec": "none", "fps": 60, "dynamic_range": "HDR10", "filesize": 470000000},
                    {"vcodec": "none", "acodec": "mp4a.40.2", "filesize": 2000000}
                  ]
                }
                """);
        var info = ytDlpService.toVideoInfo(Platform.YOUTUBE, eightKJson);
        assertEquals(List.of(4320, 2160, 1080), info.qualities());
        assertEquals(7680, info.width());
        assertEquals(4320, info.height());
        assertEquals(60, info.fps());
        assertEquals("av1", info.vcodec());
        assertTrue(info.hdr());
        assertEquals(3, info.qualityDetails().size());
        assertEquals(4320, info.qualityDetails().get(0).height());
        assertEquals("av1", info.qualityDetails().get(0).vcodec());
        assertTrue(info.qualityDetails().get(0).hdr());
        assertEquals(472000000L, info.qualityDetails().get(0).filesize());
        assertEquals("h264", info.qualityDetails().get(2).vcodec());
        assertFalse(info.qualityDetails().get(2).hdr());

        var media = YtDlpService.parseMediaInfo("""
                  Duration: 00:01:08.50, start: 0.000000, bitrate: 55000 kb/s
                  Stream #0:0[0x1](und): Video: av1 (Main) (av01 / 0x31307661), yuv420p10le(tv, bt2020nc/bt2020/smpte2084), 7680x4320, 60 fps
                  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 44100 Hz, stereo
                """);
        assertEquals("av1", media.videoCodec());
        assertEquals("aac", media.audioCodec());
        assertEquals(7680, media.width());
        assertEquals(4320, media.height());
        assertEquals(68.5, media.durationSec(), 0.01);
        assertTrue(media.is10BitOrHdr());

        assertEquals(50, YtDlpService.parseFfmpegProgressPercent("out_time_us=34250000", 68.5).orElseThrow());
        assertEquals(99, YtDlpService.parseFfmpegProgressPercent("out_time_us=70000000", 68.5).orElseThrow());
        assertTrue(YtDlpService.parseFfmpegProgressPercent("speed=4.2x", 68.5).isEmpty());
    }

    @Test
    void identifiesClientDisconnectsWithoutHidingRealServerErrors() {
        assertTrue(ApiExceptionHandler.isClientDisconnect(
                new IOException("An established connection was aborted by the software in your host machine")));
        assertTrue(ApiExceptionHandler.isClientDisconnect(new IOException("Broken pipe")));
        assertTrue(ApiExceptionHandler.isClientDisconnect(
                new RuntimeException(new IOException("Connection reset by peer"))));
        assertTrue(ApiExceptionHandler.isClientDisconnect(new AsyncRequestNotUsableException("gone")));

        assertFalse(ApiExceptionHandler.isClientDisconnect(new IOException("No space left on device")));
        assertFalse(ApiExceptionHandler.isClientDisconnect(new IllegalStateException("bug")));
    }

    @Test
    void progressTrackerWeightsTwoPartVideoAndAudioRealistically() throws Exception {
        var ctor = Class.forName("video.example.com.service.ProgressTracker").getDeclaredConstructor();
        ctor.setAccessible(true);
        Object tracker = ctor.newInstance();
        var setFormat = tracker.getClass().getDeclaredMethod("setFormat", String.class);
        setFormat.setAccessible(true);
        var update = tracker.getClass().getDeclaredMethod("update", String.class, String.class);
        update.setAccessible(true);

        setFormat.invoke(tracker, "315+140");
        var mid = (java.util.OptionalInt) update.invoke(tracker, "315", "50.0%");
        assertEquals(45, mid.orElseThrow());
        var videoDone = (java.util.OptionalInt) update.invoke(tracker, "315", "100.0%");
        assertEquals(90, videoDone.orElseThrow());
        var audioHalf = (java.util.OptionalInt) update.invoke(tracker, "140", "50.0%");
        assertEquals(95, audioHalf.orElseThrow());
    }

    @Test
    void analyticsDeduplicatesConcurrentlyPersistsAcrossRestartsAndProtectsAdmin(@TempDir Path tempDir)
            throws Exception {
        AnalyticsProperties props = new AnalyticsProperties(tempDir.toString(), "admin", "secret-pass", 24, 120);
        ObjectMapper mapper = new ObjectMapper();

        AnalyticsService service = new AnalyticsService(props, mapper);
        var initMethod = AnalyticsService.class.getDeclaredMethod("init");
        initMethod.setAccessible(true);
        initMethod.invoke(service);

        // Path sanitization: strips query strings and rejects admin/api paths
        assertEquals("/download/tiktok", AnalyticsService.sanitizePublicPath("/download/tiktok?url=secret&ref=1"));
        assertEquals("/", AnalyticsService.sanitizePublicPath("/?utm_source=test"));
        assertEquals(null, AnalyticsService.sanitizePublicPath("/admin"));
        assertEquals(null, AnalyticsService.sanitizePublicPath("/admin/analytics"));
        assertEquals(null, AnalyticsService.sanitizePublicPath("/api/analytics/events"));

        // Public API allow-list rejects client-forged terminal outcomes and admin paths
        assertThrows(ApiException.class, () -> service.recordPublicEvent(
                "evt-forged-1", "file_ready", "vis_1", "clk_1", "/download/tiktok", "tiktok"));
        assertThrows(ApiException.class, () -> service.recordPublicEvent(
                "evt-forged-2", "download_failed", "vis_1", "clk_1", "/download/tiktok", "tiktok"));
        assertThrows(ApiException.class, () -> service.recordPublicEvent(
                "evt-admin-1", "page_view", "vis_1", null, "/admin/analytics", null));

        // Same visitor opening two pages -> 2 page views, 1 unique visitor
        assertTrue(service.recordPublicEvent("pv-1", "page_view", "vis_same", null, "/?fbclid=1", null));
        assertFalse(service.recordPublicEvent("pv-1", "page_view", "vis_same", null, "/", null));
        assertTrue(service.recordPublicEvent("pv-2", "page_view", "vis_same", null, "/download/tiktok", null));

        // Concurrent duplicate download_click with identical clickId -> counted strictly once
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        Future<Boolean> f1 = pool.submit(() -> {
            ready.countDown();
            go.await();
            return service.recordPublicEvent("click:clk_dup", "download_click", "vis_same", "clk_dup",
                    "/download/youtube", "youtube");
        });
        Future<Boolean> f2 = pool.submit(() -> {
            ready.countDown();
            go.await();
            return service.recordPublicEvent("click:clk_dup", "download_click", "vis_same", "clk_dup",
                    "/download/youtube", "youtube");
        });
        ready.await();
        go.countDown();
        int recordedCount = (f1.get() ? 1 : 0) + (f2.get() ? 1 : 0);
        pool.shutdownNow();
        assertEquals(1, recordedCount, "Concurrent duplicate clickId must count exactly once");

        // Second explicit click creates a new clickId
        assertTrue(service.recordPublicEvent("click:clk_second", "download_click", "vis_other", "clk_second",
                "/download/tiktok", "tiktok"));

        // Backend-verified outcomes linked by clickId (deduplicated per clickId)
        assertTrue(service.recordDownloadOutcome("clk_dup", Platform.YOUTUBE, true));
        assertFalse(service.recordDownloadOutcome("clk_dup", Platform.YOUTUBE, true));
        assertFalse(service.recordDownloadOutcome("clk_dup", Platform.YOUTUBE, false));
        assertTrue(service.recordDownloadOutcome("clk_second", Platform.TIKTOK, false));

        @SuppressWarnings("unchecked")
        Map<String, Object> beforeRestart = (Map<String, Object>) service.summarize("today", null, null, "all")
                .get("totals");
        assertEquals(2L, beforeRestart.get("pageViews"));
        assertEquals(2, beforeRestart.get("uniqueVisitors"));
        assertEquals(2L, beforeRestart.get("downloadClicks"));
        assertEquals(1L, beforeRestart.get("filesReady"));
        assertEquals(1L, beforeRestart.get("downloadFailed"));

        // Simulate backend restart with a fresh AnalyticsService pointing at the same dataDir
        AnalyticsService restarted = new AnalyticsService(props, mapper);
        initMethod.invoke(restarted);
        Map<String, Object> summaryAfterRestart = restarted.summarize("today", null, null, "all");
        assertEquals("Asia/Ho_Chi_Minh", summaryAfterRestart.get("timezone"));
        assertEquals(false, summaryAfterRestart.get("supportsUserAccounts"));
        @SuppressWarnings("unchecked")
        Map<String, Object> afterTotals = (Map<String, Object>) summaryAfterRestart.get("totals");
        assertEquals(beforeRestart, afterTotals, "Analytics totals must persist across backend restarts");

        // Platform filter applies only to download metrics, not pageViews
        @SuppressWarnings("unchecked")
        Map<String, Object> ytTotals = (Map<String, Object>) restarted.summarize("today", null, null, "youtube")
                .get("totals");
        assertEquals(2L, ytTotals.get("pageViews"));
        assertEquals(1L, ytTotals.get("downloadClicks"));
        assertEquals(1L, ytTotals.get("filesReady"));
        assertEquals(0L, ytTotals.get("downloadFailed"));

        // Admin auth enforces 401 for missing/wrong credentials and 403 for non-admin roles
        AdminAuthService auth = new AdminAuthService(props);
        ApiException missingAuth = assertThrows(ApiException.class, () -> auth.requireAdmin(null));
        assertEquals(401, missingAuth.status());
        ApiException wrongPass = assertThrows(ApiException.class, () -> auth.login("admin", "wrong", "127.0.0.1"));
        assertEquals(401, wrongPass.status());

        AdminAuthService.AdminSession userSession = auth.createSessionForRole("viewer", "USER");
        ApiException nonAdmin = assertThrows(ApiException.class,
                () -> auth.requireAdmin("Bearer " + userSession.token()));
        assertEquals(403, nonAdmin.status());

        AdminAuthService.AdminSession adminSession = auth.login("admin", "secret-pass", "127.0.0.1");
        assertEquals("ADMIN", auth.requireAdmin("Bearer " + adminSession.token()).role());
        auth.logout("Bearer " + adminSession.token());
        assertEquals(401, assertThrows(ApiException.class,
                () -> auth.requireAdmin("Bearer " + adminSession.token())).status());
    }

    @Test
    @SuppressWarnings("unchecked")
    void aiAssistantSanitizesSensitiveDataFallsBackCleanlyAndEnforcesRateLimits() {
        // 1. ErrorTranslator produces verified structured error codes
        assertEquals(ErrorCode.VIDEO_PRIVATE, ErrorTranslator.classify("ERROR: This video is private").code());
        assertEquals(ErrorCode.VIDEO_UNAVAILABLE, ErrorTranslator.classify("ERROR: Video unavailable").code());
        assertEquals(ErrorCode.QUALITY_UNAVAILABLE,
                ErrorTranslator.classify("ERROR: Requested format is not available").code());
        assertEquals(ErrorCode.TIMEOUT, ErrorTranslator.classify("ERROR: Read timed out").code());

        // 2. AI disabled (no API key): deterministic guide still works for known errors, status never leaks key
        AiAssistantProperties disabledProps = new AiAssistantProperties(
                false, "gemini", "AIzaSecretKeyShouldNeverLeak999999", "", "gemini-2.5-flash", 10, 20, 500, 6);
        AiAssistantService disabledSvc = new AiAssistantService(disabledProps,
                (sys, turns) -> AiProviderClient.ProviderResult.fail(AiProviderClient.Status.UNAVAILABLE));
        Map<String, Object> pubStatus = disabledSvc.publicStatus();
        assertEquals(false, pubStatus.get("available"));
        assertFalse(pubStatus.toString().contains("AIzaSecretKey"));

        var timeoutGuide = disabledSvc.ask(new AiAssistantService.AskRequest(
                "Vì sao tải thất bại?",
                new AiAssistantService.AskContext("youtube", "downloading", ErrorCode.TIMEOUT, "2160p"),
                List.of()), "10.0.0.1");
        assertEquals(200, timeoutGuide.httpStatus());
        assertEquals("guide", timeoutGuide.body().get("source"));
        assertEquals(true, timeoutGuide.body().get("canRetry"));
        assertTrue(((List<String>) timeoutGuide.body().get("steps")).size() <= 3);

        // Unconfirmed PROCESSING_FAILED must NOT speculate that video is private or deleted
        var genericGuide = disabledSvc.ask(new AiAssistantService.AskRequest(
                "Vì sao tải thất bại?",
                new AiAssistantService.AskContext("tiktok", "download", ErrorCode.PROCESSING_FAILED, "best"),
                List.of()), "10.0.0.1");
        assertTrue(String.valueOf(genericGuide.body().get("reply")).contains("chưa xác nhận"));

        // 3. AI enabled: follow-up strips URLs, cookies, tokens, emails, stack traces & HTML before/after AI call
        AiAssistantProperties enabledProps = new AiAssistantProperties(
                true, "gemini", "AIzaFakeSecretKey123456789012345", "", "gemini-2.5-flash", 10, 2, 500, 2);
        StringBuilder capturedPrompt = new StringBuilder();
        AiProviderClient capturingClient = (sys, turns) -> {
            capturedPrompt.append(sys).append("\n");
            turns.forEach(t -> capturedPrompt.append(t.role()).append(":").append(t.text()).append("\n"));
            return AiProviderClient.ProviderResult.ok(
                    "<script>alert(1)</script>Bạn nên giảm độ phân giải cho mạng ổn định.\n1. Chọn 1080p.\n2. Bấm Thử lại tải.\n3. Kiểm tra Wi-Fi.\n4. Bước dư sẽ bị cắt.");
        };
        AiAssistantService enabledSvc = new AiAssistantService(enabledProps, capturingClient);

        var followUp = enabledSvc.ask(new AiAssistantService.AskRequest(
                "Mình tải https://www.youtube.com/watch?v=SECRET123 với Cookie: sid=secretCookie999 Bearer tok_secret999 user@test.com\nat video.example.com.Foo.bar(Foo.java:10) thì sao?",
                new AiAssistantService.AskContext("youtube", "downloading", ErrorCode.TIMEOUT, "2160p"),
                List.of(
                        new AiAssistantService.HistoryItem("user", "Câu cũ 1"),
                        new AiAssistantService.HistoryItem("assistant", "Trả lời cũ 1"),
                        new AiAssistantService.HistoryItem("user", "Vì sao tải thất bại?"),
                        new AiAssistantService.HistoryItem("assistant", "Do hết thời gian chờ."))),
                "10.0.0.2");
        assertEquals(200, followUp.httpStatus());
        assertEquals("ai", followUp.body().get("source"));
        assertFalse(capturedPrompt.toString().contains("SECRET123"));
        assertFalse(capturedPrompt.toString().contains("secretCookie999"));
        assertFalse(capturedPrompt.toString().contains("tok_secret999"));
        assertFalse(capturedPrompt.toString().contains("user@test.com"));
        assertFalse(capturedPrompt.toString().contains("Foo.java"));
        assertFalse(capturedPrompt.toString().contains("Câu cũ 1"), "History must be capped to maxHistoryTurns=2");
        assertFalse(String.valueOf(followUp.body().get("reply")).contains("<script>"));
        assertEquals(3, ((List<String>) followUp.body().get("steps")).size());
        assertFalse(followUp.body().toString().contains("AIzaFakeSecretKey"));

        // 4. AI timeout falls back to deterministic guide cleanly
        AiAssistantService timeoutSvc = new AiAssistantService(enabledProps,
                (sys, turns) -> AiProviderClient.ProviderResult.fail(AiProviderClient.Status.TIMEOUT));
        var timedOut = timeoutSvc.ask(new AiAssistantService.AskRequest(
                "Chi tiết hơn giúp mình khi mạng yếu ở bước này",
                new AiAssistantService.AskContext("youtube", "downloading", ErrorCode.TIMEOUT, "2160p"),
                List.of(new AiAssistantService.HistoryItem("user", "Vì sao tải thất bại?"))),
                "10.0.0.3");
        assertEquals(200, timedOut.httpStatus());
        assertEquals("timeout", timedOut.body().get("aiStatus"));
        assertEquals("guide", timedOut.body().get("source"));
        assertTrue(((List<String>) timedOut.body().get("steps")).size() > 0);

        // 5. Rate limit (2/min on enabledSvc for IP 10.0.0.2: 2nd succeeds, 3rd returns 429 with fallback guide)
        assertEquals(200, enabledSvc.ask(new AiAssistantService.AskRequest(
                "Hỏi lần 2 về chất lượng",
                new AiAssistantService.AskContext("youtube", "downloading", ErrorCode.TIMEOUT, "1080p"),
                List.of()), "10.0.0.2").httpStatus());
        var rateLimited = enabledSvc.ask(new AiAssistantService.AskRequest(
                "Hỏi lần 3 bị giới hạn",
                new AiAssistantService.AskContext("youtube", "downloading", ErrorCode.TIMEOUT, "1080p"),
                List.of()), "10.0.0.2");
        assertEquals(429, rateLimited.httpStatus());
        assertEquals("AI_RATE_LIMITED", rateLimited.body().get("code"));
        assertTrue(((List<String>) rateLimited.body().get("steps")).size() > 0,
                "Rate-limited response should still carry fallback guide when errorCode is known");

        // 6. Question too long returns 400
        var tooLong = enabledSvc.ask(new AiAssistantService.AskRequest(
                "a".repeat(600), null, List.of()), "10.0.0.9");
        assertEquals(400, tooLong.httpStatus());
        assertEquals("QUESTION_TOO_LONG", tooLong.body().get("code"));

        // 7. Out-of-scope question politely stays within downloader scope
        var outOfScope = disabledSvc.ask(new AiAssistantService.AskRequest(
                "Hãy viết công thức nấu phở bò Hà Nội ngon chuẩn vị tại nhà cho mình nhé",
                null, List.of()), "10.0.0.10");
        assertEquals(200, outOfScope.httpStatus());
        assertTrue(String.valueOf(outOfScope.body().get("reply")).contains("Nhdinh Downloader"));

        // 8. Interactive AI Actions: Developer X-Ray, Guided Tour, and LITE performance mode
        var tourAction = disabledSvc.ask(new AiAssistantService.AskRequest(
                "Bắt đầu tham quan hướng dẫn", null, List.of()), "10.0.0.11");
        List<Map<String, Object>> tourProposed = (List<Map<String, Object>>) tourAction.body().get("proposedActions");
        assertTrue(tourProposed.stream().anyMatch(a -> "START_GUIDED_TOUR".equals(a.get("type"))));

        var xrayAction = disabledSvc.ask(new AiAssistantService.AskRequest(
                "Website này được xây dựng như thế nào?", null, List.of()), "10.0.0.12");
        List<Map<String, Object>> xrayProposed = (List<Map<String, Object>>) xrayAction.body().get("proposedActions");
        assertTrue(xrayProposed.stream().anyMatch(a -> "OPEN_DEVELOPER_XRAY".equals(a.get("type"))));

        var perfAction = disabledSvc.ask(new AiAssistantService.AskRequest(
                "Máy tôi hơi yếu, website bị giật", null, List.of()), "10.0.0.13");
        List<Map<String, Object>> perfProposed = (List<Map<String, Object>>) perfAction.body().get("proposedActions");
        assertTrue(perfProposed.stream().anyMatch(a -> "REDUCE_ANIMATIONS".equals(a.get("type"))
                && Boolean.TRUE.equals(a.get("requiresConfirm"))));
    }
}
