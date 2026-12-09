package video.example.com.service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import video.example.com.config.AiAssistantProperties;

/**
 * Outbound HTTP client for AI providers (Gemini REST API or OpenAI-compatible Chat Completions).
 * Uses Java 17's built-in HttpClient with strict timeouts and never exposes API keys or raw
 * provider payloads to clients.
 */
public interface AiProviderClient {

    enum Status {
        OK,
        TIMEOUT,
        RATE_LIMITED,
        UNAVAILABLE
    }

    record ChatTurn(String role, String text) {
    }

    record ProviderResult(Status status, String text) {
        public static ProviderResult ok(String text) {
            return new ProviderResult(Status.OK, text);
        }

        public static ProviderResult fail(Status status) {
            return new ProviderResult(status, null);
        }
    }

    ProviderResult generate(String systemPrompt, List<ChatTurn> turns);

    @Component
    class HttpAiProviderClient implements AiProviderClient {

        private static final Logger log = LoggerFactory.getLogger(HttpAiProviderClient.class);
        private static final String DEFAULT_GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
        private static final String DEFAULT_OPENAI_BASE = "https://api.openai.com/v1";

        private final AiAssistantProperties props;
        private final ObjectMapper mapper;
        private final HttpClient http;

        public HttpAiProviderClient(AiAssistantProperties props, ObjectMapper mapper) {
            this.props = props;
            this.mapper = mapper;
            this.http = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(Math.min(8, props.safeTimeoutSeconds())))
                    .build();
        }

        @Override
        public ProviderResult generate(String systemPrompt, List<ChatTurn> turns) {
            if (!props.isConfigured()) {
                return ProviderResult.fail(Status.UNAVAILABLE);
            }
            try {
                if ("openai".equals(props.normalizedProvider())) {
                    return callOpenAi(systemPrompt, turns);
                }
                return callGemini(systemPrompt, turns);
            } catch (HttpTimeoutException e) {
                log.warn("AI provider request timed out after {}s", props.safeTimeoutSeconds());
                return ProviderResult.fail(Status.TIMEOUT);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return ProviderResult.fail(Status.UNAVAILABLE);
            } catch (Exception e) {
                log.warn("AI provider call failed: {}", e.getClass().getSimpleName());
                return ProviderResult.fail(Status.UNAVAILABLE);
            }
        }

        private ProviderResult callGemini(String systemPrompt, List<ChatTurn> turns) throws Exception {
            String base = (props.baseUrl() == null || props.baseUrl().isBlank())
                    ? DEFAULT_GEMINI_BASE
                    : props.baseUrl().trim().replaceAll("/+$", "");
            String model = (props.model() == null || props.model().isBlank())
                    ? "gemini-2.5-flash"
                    : props.model().trim();
            URI uri = URI.create(base + "/models/" + model + ":generateContent");

            List<Map<String, Object>> contents = new ArrayList<>();
            for (ChatTurn turn : turns) {
                String role = "assistant".equals(turn.role()) ? "model" : "user";
                contents.add(Map.of(
                        "role", role,
                        "parts", List.of(Map.of("text", turn.text()))));
            }

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("system_instruction", Map.of("parts", List.of(Map.of("text", systemPrompt))));
            body.put("contents", contents);
            body.put("generationConfig", Map.of(
                    "temperature", 0.25,
                    "maxOutputTokens", 380));

            HttpRequest request = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(props.safeTimeoutSeconds()))
                    .header("Content-Type", "application/json")
                    .header("x-goog-api-key", props.apiKey().trim())
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body), StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            int status = response.statusCode();
            if (status == 429) {
                return ProviderResult.fail(Status.RATE_LIMITED);
            }
            if (status < 200 || status >= 300) {
                log.warn("Gemini API returned HTTP {}", status);
                return ProviderResult.fail(Status.UNAVAILABLE);
            }

            JsonNode root = mapper.readTree(response.body());
            JsonNode parts = root.path("candidates").path(0).path("content").path("parts");
            if (parts.isArray()) {
                StringBuilder sb = new StringBuilder();
                for (JsonNode part : parts) {
                    String txt = part.path("text").asText("");
                    if (!txt.isBlank()) {
                        if (!sb.isEmpty()) {
                            sb.append("\n");
                        }
                        sb.append(txt.trim());
                    }
                }
                if (!sb.isEmpty()) {
                    return ProviderResult.ok(sb.toString());
                }
            }
            return ProviderResult.fail(Status.UNAVAILABLE);
        }

        private ProviderResult callOpenAi(String systemPrompt, List<ChatTurn> turns) throws Exception {
            String base = (props.baseUrl() == null || props.baseUrl().isBlank())
                    ? DEFAULT_OPENAI_BASE
                    : props.baseUrl().trim().replaceAll("/+$", "");
            String model = (props.model() == null || props.model().isBlank())
                    ? "gpt-4o-mini"
                    : props.model().trim();
            URI uri = URI.create(base + "/chat/completions");

            List<Map<String, String>> messages = new ArrayList<>();
            messages.add(Map.of("role", "system", "content", systemPrompt));
            for (ChatTurn turn : turns) {
                String role = "assistant".equals(turn.role()) ? "assistant" : "user";
                messages.add(Map.of("role", role, "content", turn.text()));
            }

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("model", model);
            body.put("messages", messages);
            body.put("temperature", 0.25);
            body.put("max_tokens", 380);

            HttpRequest request = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(props.safeTimeoutSeconds()))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + props.apiKey().trim())
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body), StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            int status = response.statusCode();
            if (status == 429) {
                return ProviderResult.fail(Status.RATE_LIMITED);
            }
            if (status < 200 || status >= 300) {
                log.warn("OpenAI-compatible API returned HTTP {}", status);
                return ProviderResult.fail(Status.UNAVAILABLE);
            }

            JsonNode root = mapper.readTree(response.body());
            String content = root.path("choices").path(0).path("message").path("content").asText("");
            if (content != null && !content.isBlank()) {
                return ProviderResult.ok(content.trim());
            }
            return ProviderResult.fail(Status.UNAVAILABLE);
        }
    }
}
