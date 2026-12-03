package video.example.com.model;

/**
 * An error whose message is safe to show to the user (Vietnamese, no stack traces or paths).
 */
public class ApiException extends RuntimeException {

    private final int status;

    public ApiException(int status, String message) {
        super(message);
        this.status = status;
    }

    public int status() {
        return status;
    }
}
