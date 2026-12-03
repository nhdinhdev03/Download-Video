package video.example.com.config;

import java.nio.file.Path;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * All runtime settings for the downloader, bound from {@code downloader.*} in application.properties.
 */
@ConfigurationProperties(prefix = "downloader")
public record DownloaderProperties(
        @DefaultValue("yt-dlp") String ytDlpPath,
        @DefaultValue("") String ffmpegLocation,
        @DefaultValue("") String cookiesFile,
        @DefaultValue("") String cookiesFromBrowser,
        @DefaultValue("") String proxy,
        @DefaultValue("") String workDir,
        @DefaultValue("4") int maxConcurrent,
        @DefaultValue("30") int fileTtlMinutes,
        @DefaultValue("900") int processTimeoutSeconds,
        @DefaultValue("60") int probeTimeoutSeconds,
        @DefaultValue("2G") String maxFilesize) {

    public Path resolvedWorkDir() {
        if (workDir == null || workDir.isBlank()) {
            return Path.of(System.getProperty("java.io.tmpdir"), "video-downloader");
        }
        return Path.of(workDir);
    }

    public int safeMaxConcurrent() {
        return Math.max(1, Math.min(maxConcurrent, 32));
    }
}
