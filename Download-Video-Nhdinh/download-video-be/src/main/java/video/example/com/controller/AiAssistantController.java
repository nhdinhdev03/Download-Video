package video.example.com.controller;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.http.HttpServletRequest;
import video.example.com.service.AiAssistantService;

/**
 * Independent AI support assistant endpoints (/api/assistant/status and /api/assistant/ask).
 * Accessible without user login, strictly rate-limited, and never exposes server debug info or keys.
 */
@RestController
@RequestMapping("/api/assistant")
public class AiAssistantController {

    private final AiAssistantService assistant;

    public AiAssistantController(AiAssistantService assistant) {
        this.assistant = assistant;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return assistant.publicStatus();
    }

    @PostMapping("/ask")
    @SuppressWarnings("unchecked")
    public ResponseEntity<Map<String, Object>> ask(
            @RequestBody(required = false) Map<String, Object> body,
            HttpServletRequest request) {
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

        AiAssistantService.AskResponse res = assistant.ask(
                new AiAssistantService.AskRequest(question, ctx, history),
                clientIp(request));
        return ResponseEntity.status(res.httpStatus()).body(res.body());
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
