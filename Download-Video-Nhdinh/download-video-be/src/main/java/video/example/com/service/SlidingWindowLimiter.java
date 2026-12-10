package video.example.com.service;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Thread-safe per-key sliding-window counter shared by public rate limiters
 * and admin login brute-force throttling.
 */
final class SlidingWindowLimiter {

    private final long windowMs;
    private final Map<String, Deque<Long>> buckets = new ConcurrentHashMap<>();

    SlidingWindowLimiter(long windowMs) {
        this.windowMs = windowMs;
    }

    /** Atomically checks limit and records a hit; returns false if the limit is already reached. */
    boolean tryAcquire(String rawKey, int maxHits) {
        String key = normalizeKey(rawKey);
        Deque<Long> bucket = buckets.computeIfAbsent(key, k -> new ArrayDeque<>());
        long now = System.currentTimeMillis();
        long cutoff = now - windowMs;
        synchronized (bucket) {
            prune(bucket, cutoff);
            if (bucket.size() >= maxHits) {
                return false;
            }
            bucket.addLast(now);
            return true;
        }
    }

    /** Returns true when recorded hits in the active window have reached {@code maxHits}. */
    boolean isBlocked(String rawKey, int maxHits) {
        Deque<Long> bucket = buckets.get(normalizeKey(rawKey));
        if (bucket == null) {
            return false;
        }
        long cutoff = System.currentTimeMillis() - windowMs;
        synchronized (bucket) {
            prune(bucket, cutoff);
            return bucket.size() >= maxHits;
        }
    }

    /** Records a hit without enforcing a cap (e.g. failed login attempts). */
    void record(String rawKey) {
        Deque<Long> bucket = buckets.computeIfAbsent(normalizeKey(rawKey), k -> new ArrayDeque<>());
        long now = System.currentTimeMillis();
        long cutoff = now - windowMs;
        synchronized (bucket) {
            prune(bucket, cutoff);
            bucket.addLast(now);
        }
    }

    void clear(String rawKey) {
        buckets.remove(normalizeKey(rawKey));
    }

    private static void prune(Deque<Long> bucket, long cutoff) {
        while (!bucket.isEmpty() && bucket.peekFirst() < cutoff) {
            bucket.removeFirst();
        }
    }

    private static String normalizeKey(String key) {
        return (key == null || key.isBlank()) ? "unknown" : key.trim();
    }
}
