package video.example.com.controller;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import jakarta.annotation.PreDestroy;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import video.example.com.service.AiAssistantService;

/**
 * Independent AI support assistant endpoints (/api/assistant/status, /api/assistant/ask,
 * and SSE streaming /api/assistant/stream).
 * Accessible without user login, strictly rate-limited, and never exposes server debug info or keys.
 */
@RestController
@RequestMapping("/api/assistant")
public class AiAssistantController {

    private final AiAssistantService assistant;
    private final ExecutorService streamPool = Executors.newFixedThreadPool(4, r -> {
        Thread t = new Thread(r, "ai-stream");
        t.setDaemon(true);
        return t;
    });

    public AiAssistantController(AiAssistantService assistant) {
        this.assistant = assistant;
    }

    @PreDestroy
    void shutdown() {
        streamPool.shutdownNow();
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return assistant.publicStatus();
    }

    @PostMapping("/ask")
    public ResponseEntity<Map<String, Object>> ask(
            @RequestBody(required = false) Map<String, Object> body,
            HttpServletRequest request) {
        AiAssistantService.AskResponse res = assistant.ask(parseRequest(body), clientIp(request));
        return ResponseEntity.status(res.httpStatus()).body(res.body());
    }

    /**
     * Streaming SSE endpoint supporting incremental text deltas and immediate stop-generating
     * cancellation when the client aborts the fetch stream.
     */
    @PostMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(
            @RequestBody(required = false) Map<String, Object> body,
            HttpServletRequest request,
            HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-cache, no-transform");
        response.setHeader("X-Accel-Buffering", "no");

        AiAssistantService.AskRequest askReq = parseRequest(body);
        String ip = clientIp(request);

        SseEmitter emitter = new SseEmitter(25_000L);
        AtomicBoolean cancelled = new AtomicBoolean(false);
        emitter.onCompletion(() -> cancelled.set(true));
        emitter.onTimeout(() -> {
            cancelled.set(true);
            try {
                emitter.complete();
            } catch (IllegalStateException ignored) {
                // ignore
            }
        });
        emitter.onError(e -> cancelled.set(true));

        streamPool.execute(() -> {
            try {
                AiAssistantService.AskResponse res = assistant.ask(askReq, ip);
                if (cancelled.get()) {
                    return;
                }
                Map<String, Object> payload = res.body();
                if (res.httpStatus() >= 400 && !payload.containsKey("reply")) {
                    emitter.send(SseEmitter.event().data(Map.of(
                            "type", "error",
                            "status", res.httpStatus(),
                            "code", String.valueOf(payload.getOrDefault("code", "ERROR")),
                            "error", String.valueOf(payload.getOrDefault("error", "Không xử lý được câu hỏi."))),
                            MediaType.APPLICATION_JSON));
                    emitter.complete();
                    return;
                }

                String reply = String.valueOf(payload.getOrDefault("reply", ""));
                // Stream reply incrementally in smooth word chunks so Stop Generating can abort promptly
                String[] words = reply.split("(?<=\\s)");
                StringBuilder batch = new StringBuilder();
                int count = 0;
                for (String w : words) {
                    if (cancelled.get()) {
                        return;
                    }
                    batch.append(w);
                    count++;
                    if (count >= 4) {
                        emitter.send(SseEmitter.event().data(
                                Map.of("type", "delta", "chunk", batch.toString()),
                                MediaType.APPLICATION_JSON));
                        batch.setLength(0);
                        count = 0;
                        Thread.sleep(18);
                    }
                }
                if (!batch.isEmpty() && !cancelled.get()) {
                    emitter.send(SseEmitter.event().data(
                            Map.of("type", "delta", "chunk", batch.toString()),
                            MediaType.APPLICATION_JSON));
                }

                if (!cancelled.get()) {
                    Map<String, Object> done = new LinkedHashMap<>(payload);
                    done.put("type", "done");
                    done.put("httpStatus", res.httpStatus());
                    emitter.send(SseEmitter.event().data(done, MediaType.APPLICATION_JSON));
                    emitter.complete();
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } catch (Exception ignored) {
                // Client disconnected / Stop Generating clicked
            }
        });

        return emitter;
    }

    private static AiAssistantService.AskRequest parseRequest(Map<String, Object> body) {
        String question = body == null ? null : str(body.get("question"));
        AiAssistantService.AskContext ctx = null;
        if (body != null && body.get("context") instanceof Map<?, ?> rawCtx) {
            ctx = new AiAssistantService.AskContext(
                    str(rawCtx.get("platform")),
                    str(rawCtx.get("stage")),
                    str(rawCtx.get("errorCode")),
                    str(rawCtx.get("quality")));
        }

        List<AiAssistantService.HistoryItem> history = new ArrayList<>();
        if (body != null && body.get("history") instanceof List<?> rawList) {
            for (Object item : rawList) {
                if (item instanceof Map<?, ?> m) {
                    history.add(new AiAssistantService.HistoryItem(str(m.get("role")), str(m.get("text"))));
                }
            }
        }
        return new AiAssistantService.AskRequest(question, ctx, history);
    }

    private static String str(Object v) {
        return v == null ? null : String.valueOf(v);
    }

    private static String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
