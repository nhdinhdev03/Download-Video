package video.example.com.model;

/**
 * An error whose message is safe to show to the user (Vietnamese, no stack traces or paths).
 */
public class ApiException extends RuntimeException {

    private final int status;
    private final String code;

    public ApiException(int status, String message) {
        this(status, null, message);
    }

    public ApiException(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public int status() {
        return status;
    }

    public String code() {
        return code;
    }
}
