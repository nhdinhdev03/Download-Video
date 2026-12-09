package video.example.com.service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import video.example.com.config.DownloaderProperties;
import video.example.com.model.ApiException;
import video.example.com.model.ErrorCode;
import video.example.com.model.Platform;
import video.example.com.model.Quality;

/**
 * Runs downloads on a bounded pool, keeps each finished file under an unguessable id, and deletes
 * files once they are older than the configured lifetime.
 */
@Service
public class DownloadJobService {

    private static final Logger log = LoggerFactory.getLogger(DownloadJobService.class);

    private final YtDlpService ytDlp;
    private final CapCutService capCut;
    private final DownloaderProperties props;
    private final Map<String, Job> jobs = new ConcurrentHashMap<>();
    private final ThreadPoolExecutor executor;
    private final ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "download-watchdog");
        t.setDaemon(true);
        return t;
    });

    public DownloadJobService(YtDlpService ytDlp, CapCutService capCut, DownloaderProperties props) {
        this.ytDlp = ytDlp;
        this.capCut = capCut;
        this.props = props;
        int n = props.safeMaxConcurrent();
        AtomicInteger counter = new AtomicInteger();
        this.executor = new ThreadPoolExecutor(n, n, 60, TimeUnit.SECONDS, new LinkedBlockingQueue<>(n * 8),
                r -> {
                    Thread t = new Thread(r, "download-" + counter.incrementAndGet());
                    t.setDaemon(true);
                    return t;
                }, new ThreadPoolExecutor.AbortPolicy());
        this.executor.allowCoreThreadTimeOut(true);
    }

    @PostConstruct
    void prepareWorkDir() {
        Path root = props.resolvedWorkDir();
        try {
            Files.createDirectories(root);
            deleteChildren(root, Duration.ZERO);
            log.info("Download folder: {}", root.toAbsolutePath());
        } catch (IOException e) {
            log.error("Cannot prepare download folder {}", root, e);
        }
    }

    public Job submit(Platform platform, String url, Quality quality, DownloadListener listener) {
        return submit(platform, url, quality, false, listener);
    }

    public Job submit(Platform platform, String url, Quality quality, boolean originalCodec,
            DownloadListener listener) {
        String id = UUID.randomUUID().toString().replace("-", "");
        Job job = new Job(id, props.resolvedWorkDir().resolve(id));
        jobs.put(id, job);
        try {
            executor.execute(() -> run(job, platform, url, quality, originalCodec, listener));
        } catch (RejectedExecutionException e) {
            jobs.remove(id);
            throw new ApiException(503, ErrorCode.SERVER_BUSY,
                    "Máy chủ đang bận với nhiều lượt tải. Hãy thử lại sau ít phút.");
        }
        synchronized (job) {
            if (!job.started) {
                listener.onStage("queued");
            }
        }
        return job;
    }

    private void run(Job job, Platform platform, String url, Quality quality, boolean originalCodec,
            DownloadListener listener) {
        if (job.cancelled) {
            discard(job);
            return;
        }
        job.workerThread = Thread.currentThread();
        synchronized (job) {
            job.started = true;
        }
        listener.onStage("fetching");
        ScheduledFuture<?> timeout = watchdog.schedule(() -> {
            job.timedOut = true;
            job.cancel();
        }, props.processTimeoutSeconds(), TimeUnit.SECONDS);
        try {
            Path file = platform == Platform.CAPCUT
                    ? capCut.download(url, quality, job.dir, listener, p -> job.process = p)
                    : ytDlp.download(platform, url, quality, originalCodec, job.dir, listener, p -> job.process = p);
            if (job.cancelled) {
                throw new IOException("cancelled");
            }
            long size = Files.size(file);
            job.file = file;
            job.finishedAt = Instant.now();
            job.finished = true;
            listener.onProgress(100, null, null);
            listener.onDone(job.id, file, size);
            log.info("Ready {} ({} bytes) from {}", file.getFileName(), size, UrlSafety.redactForLog(url));
        } catch (Exception e) {
            if (e instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            if (job.timedOut) {
                fail(job, listener, ErrorCode.TIMEOUT,
                        "Video tải quá lâu nên đã bị dừng. Hãy chọn chất lượng thấp hơn rồi thử lại.");
            } else if (job.cancelled) {
                job.finishedAt = Instant.now();
                job.finished = true;
                discard(job);
            } else if (e instanceof YtDlpService.DownloadFailedException dfe) {
                fail(job, listener, dfe.code(), dfe.getMessage());
            } else if (e instanceof ApiException ae) {
                fail(job, listener, ae.code() != null ? ae.code() : ErrorCode.PROCESSING_FAILED, ae.getMessage());
            } else if (e instanceof InterruptedException) {
                fail(job, listener, ErrorCode.SERVER_BUSY, "Máy chủ đang dừng. Hãy thử lại sau.");
            } else {
                log.error("Download error for {}", UrlSafety.redactForLog(url), e);
                fail(job, listener, ErrorCode.PROCESSING_FAILED, ErrorTranslator.GENERIC);
            }
        } finally {
            timeout.cancel(false);
            job.process = null;
            job.workerThread = null;
        }
    }

    private void fail(Job job, DownloadListener listener, String code, String message) {
        job.finishedAt = Instant.now();
        job.finished = true;
        if (!job.cancelled || job.timedOut) {
            listener.onError(code, message);
        }
        discard(job);
    }

    private void discard(Job job) {
        jobs.remove(job.id);
        deleteQuietly(job.dir);
    }

    public Optional<Job> find(String id) {
        if (id == null || !id.matches("[a-f0-9]{32}")) {
            return Optional.empty();
        }
        return Optional.ofNullable(jobs.get(id));
    }

    public int activeCount() {
        return executor.getActiveCount();
    }

    public int queuedCount() {
        return executor.getQueue().size();
    }

    @Scheduled(fixedDelay = 5 * 60 * 1000L, initialDelay = 5 * 60 * 1000L)
    void cleanup() {
        Duration ttl = Duration.ofMinutes(Math.max(1, props.fileTtlMinutes()));
        Instant cutoff = Instant.now().minus(ttl);
        jobs.values().removeIf(job -> {
            Instant ref = job.finishedAt != null ? job.finishedAt : job.createdAt;
            boolean expired = job.finished && ref.isBefore(cutoff);
            if (expired) {
                deleteQuietly(job.dir);
            }
            return expired;
        });
        // Folders left behind by a crash or a restart.
        deleteChildren(props.resolvedWorkDir(), ttl.plusMinutes(30));
    }

    private void deleteChildren(Path root, Duration olderThan) {
        if (!Files.isDirectory(root)) {
            return;
        }
        Instant cutoff = Instant.now().minus(olderThan);
        try (Stream<Path> children = Files.list(root)) {
            children.filter(p -> !jobs.containsKey(p.getFileName().toString()))
                    .filter(p -> {
                        try {
                            return Files.getLastModifiedTime(p).toInstant().isBefore(cutoff)
                                    || olderThan.isZero();
                        } catch (IOException e) {
                            return false;
                        }
                    })
                    .forEach(DownloadJobService::deleteQuietly);
        } catch (IOException e) {
            log.warn("Cleanup of {} failed: {}", root, e.getMessage());
        }
    }

    static void deleteQuietly(Path path) {
        if (path == null || !Files.exists(path)) {
            return;
        }
        try (Stream<Path> walk = Files.walk(path)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> {
                try {
                    Files.deleteIfExists(p);
                } catch (IOException ignored) {
                    // file may still be open on Windows; the next cleanup round retries
                }
            });
        } catch (IOException ignored) {
            // ignore
        }
    }

    @PreDestroy
    void shutdown() {
        jobs.values().forEach(Job::cancel);
        executor.shutdownNow();
        watchdog.shutdownNow();
        jobs.values().forEach(j -> deleteQuietly(j.dir));
    }

    /** One download: its folder, its process while running, its file once ready. */
    public static final class Job {
        private final String id;
        private final Path dir;
        private final Instant createdAt = Instant.now();
        private volatile Instant finishedAt;
        private boolean started;
        private volatile Thread workerThread;
        private volatile Process process;
        private volatile Path file;
        private volatile boolean finished;
        private volatile boolean cancelled;
        private volatile boolean timedOut;

        Job(String id, Path dir) {
            this.id = id;
            this.dir = dir;
        }

        public String id() {
            return id;
        }

        public Path file() {
            return file;
        }

        public boolean isFinished() {
            return finished;
        }

        public boolean hasFile() {
            return file != null && Files.isRegularFile(file);
        }

        /** Stops the running yt-dlp (and its ffmpeg children). */
        public void cancel() {
            if (finished && !timedOut) {
                return;
            }
            cancelled = true;
            Thread t = workerThread;
            if (t != null) {
                t.interrupt();
            }
            Process p = process;
            if (p != null && p.isAlive()) {
                YtDlpService.destroyTree(p);
            }
        }
    }
}
