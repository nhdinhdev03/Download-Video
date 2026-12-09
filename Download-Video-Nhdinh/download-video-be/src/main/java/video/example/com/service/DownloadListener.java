package video.example.com.service;

import java.nio.file.Path;

/**
 * Callbacks a download job reports through. Called from the worker thread.
 */
public interface DownloadListener {

    /** stage: queued, fetching, downloading, processing */
    void onStage(String stage);

    void onProgress(int percent, String speed, String eta);

    void onDone(String jobId, Path file, long size);

    void onError(String message);

    default void onError(String code, String message) {
        onError(message);
    }

    /** Optional metadata attached to the completion event (e.g. transcoded=true). */
    default void onMeta(String key, Object value) {
    }
}
