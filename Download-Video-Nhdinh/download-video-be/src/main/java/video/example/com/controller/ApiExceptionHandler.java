package video.example.com.controller;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import jakarta.servlet.http.HttpServletResponse;
import video.example.com.model.ApiException;

/**
 * Every error leaves the API as {"error": "..."} with a message the user can read.
 */
@RestControllerAdvice
public class ApiExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Map<String, String>> api(ApiException e) {
        return body(HttpStatus.valueOf(e.status()), e.code(), e.getMessage());
    }

    @ExceptionHandler({ HttpMessageNotReadableException.class, MissingServletRequestParameterException.class })
    public ResponseEntity<Map<String, String>> badRequest(Exception e) {
        return body(HttpStatus.BAD_REQUEST, "Yêu cầu không hợp lệ. Hãy dán link video rồi thử lại.");
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Map<String, String>> typeMismatch(MethodArgumentTypeMismatchException e) {
        return body(HttpStatus.BAD_REQUEST, "Tham số yêu cầu không hợp lệ.");
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<Map<String, String>> methodNotAllowed(HttpRequestMethodNotSupportedException e) {
        return body(HttpStatus.METHOD_NOT_ALLOWED, "Phương thức yêu cầu không được hỗ trợ.");
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<Map<String, String>> notFound(NoResourceFoundException e) {
        return body(HttpStatus.NOT_FOUND, "Không tìm thấy địa chỉ này.");
    }

    @ExceptionHandler(AsyncRequestNotUsableException.class)
    public void clientGone(AsyncRequestNotUsableException e) {
        log.debug("Client disconnected: {}", e.getMessage());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, String>> other(Exception e, HttpServletResponse response) {
        if (isClientDisconnect(e)) {
            log.debug("Client disconnected: {}", e.getMessage());
            return null;
        }
        if (response != null && response.isCommitted()) {
            log.warn("Error after response committed: {}", e.getMessage());
            return null;
        }
        log.error("Unhandled error", e);
        return body(HttpStatus.INTERNAL_SERVER_ERROR, "Lỗi máy chủ. Hãy thử lại sau.");
    }

    /**
     * Returns true when the error is a normal client disconnect (browser tab closed, SSE cancelled,
     * or download aborted) rather than a server failure.
     */
    public static boolean isClientDisconnect(Throwable t) {
        Throwable cur = t;
        int depth = 0;
        while (cur != null && depth++ < 16) {
            if (cur instanceof AsyncRequestNotUsableException
                    || cur.getClass().getName().endsWith("ClientAbortException")) {
                return true;
            }
            if (cur instanceof IOException) {
                String msg = cur.getMessage();
                if (msg != null) {
                    String lower = msg.toLowerCase(Locale.ROOT);
                    if (lower.contains("broken pipe")
                            || lower.contains("connection reset")
                            || lower.contains("aborted by the software")
                            || lower.contains("forcibly closed")
                            || lower.contains("connection closed")
                            || lower.contains("stream closed")
                            || lower.contains("socket closed")) {
                        return true;
                    }
                }
            }
            cur = cur.getCause();
        }
        return false;
    }

    private static ResponseEntity<Map<String, String>> body(HttpStatus status, String message) {
        return body(status, null, message);
    }

    private static ResponseEntity<Map<String, String>> body(HttpStatus status, String code, String message) {
        Map<String, String> payload = new LinkedHashMap<>();
        payload.put("error", message);
        if (code != null && !code.isBlank()) {
            payload.put("code", code);
        }
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).body(payload);
    }
}
