package video.example.com.service;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

import video.example.com.config.AiAssistantProperties;
import video.example.com.model.ErrorCode;
import video.example.com.model.Platform;

/**
 * Orchestrates the AI support assistant:
 * <ul>
 * <li>Strict input sanitization (removes URLs, cookies, tokens, emails, stack traces, and raw logs).</li>
 * <li>Per-IP rate limiting independent from download endpoints.</li>
 * <li>Prioritizes verified deterministic guides for known errors and falls back cleanly when AI is
 * disabled, timed out, rate-limited, or unavailable.</li>
 * </ul>
 */
@Service
public class AiAssistantService {

    private static final long RATE_WINDOW_MS = 60_000L;
    private static final int MAX_STEPS = 3;
    private static final int MAX_TURN_LEN = 320;

    private static final Set<String> ALLOWED_STAGES = Set.of(
            "validate", "preview", "queued", "fetching", "downloading",
            "cleaning", "processing", "transcoding", "download");

    private static final Pattern HTTP_URL = Pattern.compile("(?i)https?://\\S+");
    private static final Pattern BARE_URL = Pattern.compile(
            "(?i)\\b(?:www\\.)?(?:[a-z0-9-]+\\.)*(?:tiktok\\.com|facebook\\.com|fb\\.watch|fb\\.com|instagram\\.com|instagr\\.am|capcut\\.com|youtube\\.com|youtu\\.be)/\\S*");
    private static final Pattern BEARER_TOKEN = Pattern.compile("(?i)\\b(?:bearer|token|apikey|api_key|authorization|cookie|set-cookie)\\s*[:=]?\\s*[^\\s,;]{6,}(?:;\\s*[a-z0-9_.-]+\\s*=[^\\s,;]+)*");
    private static final Pattern SECRET_PREFIX = Pattern.compile("\\b(?:AIza[0-9A-Za-z_-]{16,}|sk-[0-9A-Za-z_-]{16,}|eyJ[0-9A-Za-z_-]{10,}\\.[0-9A-Za-z_-]{10,}\\.[0-9A-Za-z_-]{5,})\\b");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("(?i)\\b[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}\\b");
    private static final Pattern STACK_TRACE_LINE = Pattern.compile("(?im)(?:\\bat\\s+[\\w.$<>/-]+\\s*\\([^)\\r\\n]*:\\d+[^)\\r\\n]*\\)|^\\s*Caused by:.*$|[a-z0-9_]+(?:\\.[a-z0-9_]+)+\\.[A-Z][\\w$]*(?:Exception|Error)\\b[^\\r\\n]*)");
    private static final Pattern HTML_TAG = Pattern.compile("<[^>]+>");
    private static final Pattern STEP_PREFIX = Pattern.compile("^\\s*(?:\\d+[.)]|[-*•])\\s+");
    private static final Pattern SAFE_QUALITY = Pattern.compile("^[a-zA-Z0-9._-]{1,16}$");

    private final AiAssistantProperties props;
    private final AiProviderClient providerClient;
    private final Map<String, Deque<Long>> rateBuckets = new ConcurrentHashMap<>();
    private final Semaphore concurrencyGate = new Semaphore(8);

    public record AskContext(String platform, String stage, String errorCode, String quality) {
    }

    public record HistoryItem(String role, String text) {
    }

    public record AskRequest(String question, AskContext context, List<HistoryItem> history) {
    }

    public record AskResponse(
            int httpStatus,
            Map<String, Object> body) {
    }

    public AiAssistantService(AiAssistantProperties props, AiProviderClient providerClient) {
        this.props = props;
        this.providerClient = providerClient;
    }

    public Map<String, Object> publicStatus() {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("available", props.isConfigured());
        res.put("mode", props.isConfigured() ? "ai" : "guide_only");
        res.put("maxQuestionLength", props.safeMaxQuestionLength());
        res.put("platforms", List.of("tiktok", "facebook", "instagram", "capcut", "youtube"));
        return res;
    }

    public AskResponse ask(AskRequest request, String clientIp) {
        AskContext rawCtx = request != null ? request.context() : null;
        String platform = normalizePlatform(rawCtx != null ? rawCtx.platform() : null);
        String stage = normalizeStage(rawCtx != null ? rawCtx.stage() : null);
        String errorCode = ErrorCode.normalize(rawCtx != null ? rawCtx.errorCode() : null);
        String quality = normalizeQuality(rawCtx != null ? rawCtx.quality() : null);

        if (!allowRequest(clientIp)) {
            AiSupportKnowledge.SupportGuide fallback = AiSupportKnowledge.guideForError(errorCode, platform, stage);
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("error", "Bạn đã tạm hết lượt hỏi trợ lý trong phút này. Hãy thử lại sau khoảng 1 phút hoặc xem hướng dẫn có sẵn.");
            body.put("code", "AI_RATE_LIMITED");
            body.put("aiStatus", "rate_limited");
            body.put("retryAfterSeconds", 60);
            if (fallback != null) {
                body.put("reply", fallback.reply());
                body.put("steps", capSteps(fallback.steps()));
                body.put("source", "guide");
                body.put("canRetry", fallback.canRetry());
                body.put("actions", fallback.actions());
                body.put("suggestions", fallback.suggestions());
            }
            body.put("context", contextMap(platform, stage, errorCode));
            return new AskResponse(429, body);
        }

        String rawQuestion = request != null ? request.question() : null;
        if (rawQuestion == null || rawQuestion.isBlank()) {
            return new AskResponse(400, Map.of(
                    "error", "Hãy nhập câu hỏi hoặc chọn một gợi ý bên dưới.",
                    "code", "INVALID_QUESTION"));
        }
        if (rawQuestion.trim().length() > props.safeMaxQuestionLength()) {
            return new AskResponse(400, Map.of(
                    "error", "Câu hỏi quá dài (tối đa " + props.safeMaxQuestionLength() + " ký tự). Hãy rút gọn câu hỏi.",
                    "code", "QUESTION_TOO_LONG"));
        }

        String cleanQuestion = sanitizeUserText(rawQuestion, props.safeMaxQuestionLength());
        if (cleanQuestion.isBlank()) {
            return new AskResponse(400, Map.of(
                    "error", "Hãy mô tả ngắn câu hỏi của bạn (không cần dán link video hay thông tin riêng tư).",
                    "code", "INVALID_QUESTION"));
        }

        List<AiProviderClient.ChatTurn> cleanHistory = sanitizeHistory(request.history());

        // Strict product scope guard
        if (AiSupportKnowledge.isClearlyOutOfScope(cleanQuestion, errorCode)) {
            return new AskResponse(200, buildBody(
                    "Tôi chỉ hỗ trợ các vấn đề liên quan đến Nhdinh Downloader: cách tải video, chọn chất lượng và xử lý lỗi tải trên TikTok, Facebook, Instagram, CapCut và YouTube.",
                    List.of(
                            "Bạn có thể hỏi cách tải video về điện thoại hoặc máy tính.",
                            "Hoặc cho tôi biết nền tảng và lỗi gặp phải để hướng dẫn cách khắc phục."),
                    "guide",
                    props.isConfigured() ? "ok" : "disabled",
                    null,
                    false,
                    List.of(AiSupportKnowledge.ACTION_OPEN_GUIDE),
                    AiSupportKnowledge.suggestionsFor(null, platform),
                    platform, stage, errorCode));
        }

        AiSupportKnowledge.SupportGuide topicGuide = AiSupportKnowledge.matchTopicGuide(
                cleanQuestion, errorCode, platform, stage);
        AiSupportKnowledge.SupportGuide errorGuide = AiSupportKnowledge.guideForError(errorCode, platform, stage);

        boolean hasFollowUpHistory = !cleanHistory.isEmpty();

        // 1. Prioritize verified deterministic guides for known errors & direct FAQ/interactive queries
        if (topicGuide != null && (!hasFollowUpHistory || topicGuide.deterministicError())) {
            if (!hasFollowUpHistory || !props.isConfigured() || !topicGuide.proposedActions().isEmpty()) {
                return new AskResponse(200, buildBody(
                        topicGuide.reply(),
                        topicGuide.steps(),
                        "guide",
                        props.isConfigured() ? "ok" : "disabled",
                        null,
                        topicGuide.canRetry(),
                        topicGuide.actions(),
                        topicGuide.proposedActions(),
                        topicGuide.suggestions(),
                        platform, stage, errorCode));
            }
        }

        // 2. Contextual follow-ups or open questions -> call AI provider when configured
        if (props.isConfigured()) {
            if (!concurrencyGate.tryAcquire()) {
                return fallbackResponse(
                        topicGuide,
                        errorGuide,
                        "rate_limited",
                        "Hệ thống AI đang phục vụ nhiều yêu cầu đồng thời. Đang hiển thị hướng dẫn có sẵn.",
                        platform, stage, errorCode);
            }
            try {
                String systemPrompt = buildSystemPrompt(platform, stage, errorCode, quality, errorGuide);
                List<AiProviderClient.ChatTurn> outbound = new ArrayList<>(cleanHistory);
                outbound.add(new AiProviderClient.ChatTurn("user", cleanQuestion));

                AiProviderClient.ProviderResult aiRes = providerClient.generate(systemPrompt, outbound);
                if (aiRes.status() == AiProviderClient.Status.OK && aiRes.text() != null && !aiRes.text().isBlank()) {
                    ParsedAnswer parsed = parsePlainTextAnswer(aiRes.text());
                    boolean canRetry = AiSupportKnowledge.isRetryableCode(errorCode);
                    List<String> actions = errorCode != null
                            ? AiSupportKnowledge.defaultActionsFor(errorCode)
                            : List.of(AiSupportKnowledge.ACTION_OPEN_GUIDE);
                    List<AiSupportKnowledge.ProposedAction> proposed = topicGuide != null
                            ? topicGuide.proposedActions()
                            : List.of();
                    return new AskResponse(200, buildBody(
                            parsed.reply(),
                            parsed.steps(),
                            "ai",
                            "ok",
                            null,
                            canRetry,
                            actions,
                            proposed,
                            AiSupportKnowledge.suggestionsFor(errorCode, platform),
                            platform, stage, errorCode));
                }

                // Provider timeout / rate-limit / unavailable -> fall back cleanly to fixed guide if available
                String aiStatus = switch (aiRes.status()) {
                    case TIMEOUT -> "timeout";
                    case RATE_LIMITED -> "rate_limited";
                    default -> "unavailable";
                };
                String notice = switch (aiRes.status()) {
                    case TIMEOUT -> "Trợ lý AI phản hồi quá thời gian chờ. Hệ thống đang hiển thị hướng dẫn có sẵn.";
                    case RATE_LIMITED -> "Dịch vụ AI đang tạm hết lượt xử lý. Hệ thống đang hiển thị hướng dẫn có sẵn.";
                    default -> "Dịch vụ AI hiện tạm không khả dụng. Hệ thống đang hiển thị hướng dẫn có sẵn.";
                };
                return fallbackResponse(topicGuide, errorGuide, aiStatus, notice, platform, stage, errorCode);
            } finally {
                concurrencyGate.release();
            }
        }

        // 3. AI disabled / no API key configured -> deterministic guide or honest clarification request
        String disabledNotice = "Trợ lý AI trực tuyến chưa được bật; đang trả lời bằng hướng dẫn xác minh sẵn của hệ thống.";
        return fallbackResponse(topicGuide, errorGuide, "disabled", disabledNotice, platform, stage, errorCode);
    }

    private AskResponse fallbackResponse(
            AiSupportKnowledge.SupportGuide topicGuide,
            AiSupportKnowledge.SupportGuide errorGuide,
            String aiStatus,
            String statusNotice,
            String platform,
            String stage,
            String errorCode) {
        AiSupportKnowledge.SupportGuide best = topicGuide != null ? topicGuide : errorGuide;
        if (best != null) {
            return new AskResponse(200, buildBody(
                    best.reply(),
                    best.steps(),
                    "guide",
                    aiStatus,
                    statusNotice,
                    best.canRetry(),
                    best.actions(),
                    best.proposedActions(),
                    best.suggestions(),
                    platform, stage, errorCode));
        }

        // Not enough context and no AI available: honestly state what information is needed
        return new AskResponse(200, buildBody(
                "Tôi cần thêm một chút thông tin để hướng dẫn chính xác hơn (và không tự suy đoán nguyên nhân lỗi).",
                List.of(
                        "Cho tôi biết bạn đang tải video từ nền tảng nào (TikTok, Facebook, Instagram, CapCut hay YouTube).",
                        "Bạn đang gặp vấn đề ở bước nào (dán link, xem trước, chọn chất lượng hay đang tải) và thông báo lỗi hiển thị là gì.",
                        "Bạn cũng có thể bấm Mở hướng dẫn chi tiết hoặc chọn một câu hỏi gợi ý bên dưới."),
                "fallback",
                aiStatus,
                statusNotice,
                false,
                List.of(AiSupportKnowledge.ACTION_OPEN_GUIDE),
                AiSupportKnowledge.suggestionsFor(null, platform),
                platform, stage, errorCode));
    }

    private String buildSystemPrompt(
            String platform,
            String stage,
            String errorCode,
            String quality,
            AiSupportKnowledge.SupportGuide verifiedGuide) {
        StringBuilder sb = new StringBuilder();
        sb.append("Bạn là Trợ lý hỗ trợ cho ứng dụng web Nhdinh Downloader (tải video công khai từ TikTok, Facebook, Instagram, CapCut không logo, và YouTube tới 8K/MP3). ")
                .append("QUY TẮC BẮT BUỘC:\n")
                .append("1. Chỉ trả lời bằng tiếng Việt ngắn gọn, thân thiện, thuần văn bản (không HTML, không mã lệnh).\n")
                .append("2. Nếu hướng dẫn nhiều bước, liệt kê tối đa 3 bước dạng '1. ...', '2. ...', '3. ...'.\n")
                .append("3. Chỉ trả lời trong phạm vi sử dụng web tải video này (cách tải, chọn chất lượng, xử lý lỗi). Từ chối lịch sự câu hỏi ngoài phạm vi.\n")
                .append("4. TUYỆT ĐỐI KHÔNG tự suy đoán video bị riêng tư, bị xóa, bị chặn hay lỗi bản quyền nếu mã lỗi backend không xác nhận. Nếu thiếu dữ liệu, nói rõ bạn cần thêm thông tin gì.\n")
                .append("5. Chỉ đề xuất thao tác có thật trên web: dán link công khai, bấm Xem trước, đổi độ phân giải hoặc chế độ Phát mượt mọi máy, bấm Thử lại tải, hoặc mở trang Hướng dẫn.\n");

        sb.append("\nNGỮ CẢNH ĐÃ XÁC MINH TỪ HỆ THỐNG:\n");
        sb.append("- Nền tảng: ").append(platform != null ? AiSupportKnowledge.platformDisplay(platform) : "Chưa xác định").append("\n");
        sb.append("- Bước xử lý: ").append(stage != null ? AiSupportKnowledge.stageLabelVi(stage) : "Chưa xác định").append("\n");
        sb.append("- Mã lỗi backend xác nhận: ").append(errorCode != null ? errorCode : "Không có mã lỗi cụ thể").append("\n");
        if (quality != null) {
            sb.append("- Chất lượng đang chọn: ").append(quality).append("\n");
        }
        if (verifiedGuide != null) {
            sb.append("- Hướng dẫn chuẩn của hệ thống cho mã lỗi này: ").append(verifiedGuide.reply()).append("\n");
        }
        return sb.toString();
    }

    public static String sanitizeUserText(String raw, int maxLen) {
        if (raw == null) {
            return "";
        }
        String s = STACK_TRACE_LINE.matcher(raw).replaceAll("");
        s = HTTP_URL.matcher(s).replaceAll("[đã ẩn liên kết]");
        s = BARE_URL.matcher(s).replaceAll("[đã ẩn liên kết]");
        s = BEARER_TOKEN.matcher(s).replaceAll("[đã ẩn thông tin nhạy cảm]");
        s = SECRET_PREFIX.matcher(s).replaceAll("[đã ẩn thông tin nhạy cảm]");
        s = EMAIL_PATTERN.matcher(s).replaceAll("[đã ẩn email]");
        s = HTML_TAG.matcher(s).replaceAll(" ");
        s = s.replaceAll("[\\p{Cntrl}&&[^\n\t]]", " ");
        s = s.replaceAll("\\s+", " ").trim();
        if (s.length() > maxLen) {
            s = s.substring(0, maxLen).trim();
        }
        return s;
    }

    private List<AiProviderClient.ChatTurn> sanitizeHistory(List<HistoryItem> rawHistory) {
        if (rawHistory == null || rawHistory.isEmpty() || props.safeMaxHistoryTurns() <= 0) {
            return List.of();
        }
        int limit = props.safeMaxHistoryTurns();
        int start = Math.max(0, rawHistory.size() - limit);
        List<AiProviderClient.ChatTurn> out = new ArrayList<>();
        for (int i = start; i < rawHistory.size(); i++) {
            HistoryItem item = rawHistory.get(i);
            if (item == null || item.text() == null) {
                continue;
            }
            String role = "assistant".equalsIgnoreCase(item.role()) ? "assistant" : "user";
            String clean = sanitizeUserText(item.text(), MAX_TURN_LEN);
            if (!clean.isBlank()) {
                out.add(new AiProviderClient.ChatTurn(role, clean));
            }
        }
        return out;
    }

    private boolean allowRequest(String clientIp) {
        String key = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        Deque<Long> bucket = rateBuckets.computeIfAbsent(key, k -> new ArrayDeque<>());
        long now = System.currentTimeMillis();
        long cutoff = now - RATE_WINDOW_MS;
        int maxPerMin = props.safeRateLimitPerMinute();
        synchronized (bucket) {
            while (!bucket.isEmpty() && bucket.peekFirst() < cutoff) {
                bucket.removeFirst();
            }
            if (bucket.size() >= maxPerMin) {
                return false;
            }
            bucket.addLast(now);
            return true;
        }
    }

    private record ParsedAnswer(String reply, List<String> steps) {
    }

    static ParsedAnswer parsePlainTextAnswer(String rawText) {
        String safe = HTML_TAG.matcher(rawText == null ? "" : rawText).replaceAll("").trim();
        String[] lines = safe.split("\\R");
        List<String> intro = new ArrayList<>();
        List<String> steps = new ArrayList<>();

        for (String rawLine : lines) {
            String line = rawLine.trim();
            if (line.isEmpty()) {
                continue;
            }
            if (STEP_PREFIX.matcher(line).find()) {
                String cleanStep = STEP_PREFIX.matcher(line).replaceFirst("").trim();
                if (!cleanStep.isBlank() && steps.size() < MAX_STEPS) {
                    steps.add(cleanStep);
                }
            } else if (steps.isEmpty()) {
                intro.add(line);
            }
        }

        String summary = String.join(" ", intro).trim();
        if (summary.isEmpty() && !steps.isEmpty()) {
            summary = steps.remove(0);
        }
        if (summary.length() > 420) {
            summary = summary.substring(0, 417).trim() + "...";
        }
        return new ParsedAnswer(summary, capSteps(steps));
    }

    private static List<String> capSteps(List<String> steps) {
        if (steps == null || steps.isEmpty()) {
            return List.of();
        }
        List<String> out = new ArrayList<>();
        for (String step : steps) {
            if (step != null && !step.isBlank()) {
                out.add(step.trim());
                if (out.size() >= MAX_STEPS) {
                    break;
                }
            }
        }
        return List.copyOf(out);
    }

    private static Map<String, Object> buildBody(
            String reply,
            List<String> steps,
            String source,
            String aiStatus,
            String statusNotice,
            boolean canRetry,
            List<String> actions,
            List<String> suggestions,
            String platform,
            String stage,
            String errorCode) {
        return buildBody(reply, steps, source, aiStatus, statusNotice, canRetry, actions, List.of(), suggestions,
                platform, stage, errorCode);
    }

    private static Map<String, Object> buildBody(
            String reply,
            List<String> steps,
            String source,
            String aiStatus,
            String statusNotice,
            boolean canRetry,
            List<String> actions,
            List<AiSupportKnowledge.ProposedAction> proposedActions,
            List<String> suggestions,
            String platform,
            String stage,
            String errorCode) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("reply", reply);
        body.put("steps", capSteps(steps));
        body.put("source", source);
        body.put("aiStatus", aiStatus);
        if (statusNotice != null && !statusNotice.isBlank()) {
            body.put("statusNotice", statusNotice);
        }
        body.put("canRetry", canRetry);
        body.put("actions", actions != null ? actions : List.of());
        body.put("proposedActions", serializeProposedActions(proposedActions));
        body.put("suggestions", suggestions != null ? suggestions : List.of());
        body.put("context", contextMap(platform, stage, errorCode));
        return body;
    }

    private static List<Map<String, Object>> serializeProposedActions(
            List<AiSupportKnowledge.ProposedAction> actions) {
        if (actions == null || actions.isEmpty()) {
            return List.of();
        }
        List<Map<String, Object>> list = new ArrayList<>();
        for (AiSupportKnowledge.ProposedAction a : actions) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("type", a.type());
            item.put("label", a.label());
            item.put("params", a.params() != null ? a.params() : Map.of());
            item.put("requiresConfirm", a.requiresConfirm());
            list.add(item);
        }
        return list;
    }

    private static Map<String, Object> contextMap(String platform, String stage, String errorCode) {
        Map<String, Object> ctx = new LinkedHashMap<>();
        ctx.put("platform", platform);
        ctx.put("stage", stage);
        ctx.put("errorCode", errorCode);
        return ctx;
    }

    private static String normalizePlatform(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return Platform.fromId(raw.trim().toLowerCase(Locale.ROOT)).map(Platform::id).orElse(null);
    }

    private static String normalizeStage(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String lower = raw.trim().toLowerCase(Locale.ROOT);
        return ALLOWED_STAGES.contains(lower) ? lower : null;
    }

    private static String normalizeQuality(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        return SAFE_QUALITY.matcher(trimmed).matches() ? trimmed : null;
    }
}
