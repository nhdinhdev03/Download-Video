package video.example.com.service;

import java.util.Locale;

import video.example.com.model.ErrorCode;

/**
 * Turns yt-dlp's English error output into a verified error code and short Vietnamese message.
 */
public final class ErrorTranslator {

    public static final String GENERIC = "Không xử lý được video này. Hãy thử lại hoặc dùng một link khác.";

    public record TranslatedError(String code, String message) {
    }

    private ErrorTranslator() {
    }

    public static String translate(String output) {
        return classify(output).message();
    }

    public static TranslatedError classify(String output) {
        if (output == null || output.isBlank()) {
            return new TranslatedError(ErrorCode.PROCESSING_FAILED, GENERIC);
        }
        String o = output.toLowerCase(Locale.ROOT);

        if (o.contains("unsupported url")) {
            return new TranslatedError(
                    ErrorCode.INVALID_URL,
                    "Link này không phải link video được hỗ trợ. Hãy mở video, bấm Chia sẻ và sao chép lại link.");
        }
        if (o.contains("drm") || o.contains("widevine") || o.contains("members-only")
                || o.contains("join this channel") || o.contains("requires payment")
                || o.contains("purchase this video")) {
            return new TranslatedError(
                    ErrorCode.DRM_OR_PAID,
                    "Video có bảo vệ bản quyền (DRM), yêu cầu hội viên hoặc trả phí nên không được hỗ trợ.");
        }
        if (o.contains("confirm your age") || o.contains("age-restricted")) {
            return new TranslatedError(
                    ErrorCode.AGE_RESTRICTED,
                    "Video giới hạn độ tuổi trên YouTube và yêu cầu xác minh tài khoản nên không tải được.");
        }
        if (o.contains("live event will begin") || o.contains("premieres in")
                || o.contains("live stream recording is not available")
                || o.contains("this live event has ended")) {
            return new TranslatedError(
                    ErrorCode.LIVE_UNSUPPORTED,
                    "Video đang phát trực tiếp hoặc chưa công chiếu nên chưa thể tải.");
        }
        if (o.contains("sign in to confirm") || o.contains("not a bot")) {
            return new TranslatedError(
                    ErrorCode.AUTH_REQUIRED,
                    "Nền tảng đang yêu cầu xác minh. Quản trị viên cần cấu hình cookies cho máy chủ, rồi thử lại.");
        }
        if (o.contains("private video") || o.contains("video is private") || o.contains("this account is private")
                || o.contains("content isn't available") && o.contains("private")) {
            return new TranslatedError(
                    ErrorCode.VIDEO_PRIVATE,
                    "Video đang ở chế độ riêng tư nên không tải được.");
        }
        if (o.contains("http error 429") || o.contains("too many requests")) {
            return new TranslatedError(
                    ErrorCode.RATE_LIMITED,
                    "Nền tảng đang giới hạn lượt truy cập. Hãy thử lại sau vài phút.");
        }
        if (o.contains("login required") || o.contains("rate-limit reached") || o.contains("requires authentication")
                || o.contains("use --cookies") || o.contains("logged-in") || o.contains("log in")
                || o.contains("registered users")) {
            return new TranslatedError(
                    ErrorCode.AUTH_REQUIRED,
                    "Nền tảng yêu cầu đăng nhập để xem video này. Quản trị viên cần cấu hình cookies cho máy chủ.");
        }
        if (o.contains("not available in your country") || o.contains("geo restrict") || o.contains("geo-restrict")
                || o.contains("uploader has not made this video available in your country")) {
            return new TranslatedError(
                    ErrorCode.GEO_RESTRICTED,
                    "Video bị giới hạn theo khu vực, máy chủ không xem được.");
        }
        if (o.contains("requested format is not available") || o.contains("format is not available")) {
            return new TranslatedError(
                    ErrorCode.QUALITY_UNAVAILABLE,
                    "Chất lượng bạn chọn không có sẵn ở video nguồn. Hãy chọn Tự động · Tốt nhất hoặc mức thấp hơn.");
        }
        if (o.contains("no video formats found") || o.contains("there is no video") || o.contains("no video could be found")) {
            return new TranslatedError(
                    ErrorCode.NO_VIDEO_IN_POST,
                    "Bài viết này không có video để tải.");
        }
        if (o.contains("larger than max-filesize") || o.contains("max-filesize")) {
            return new TranslatedError(
                    ErrorCode.FILESIZE_EXCEEDED,
                    "Video vượt quá dung lượng tối đa máy chủ cho phép.");
        }
        if (o.contains("ffmpeg") && (o.contains("not found") || o.contains("not installed"))) {
            return new TranslatedError(
                    ErrorCode.FFMPEG_MISSING,
                    "Máy chủ thiếu FFmpeg nên không ghép được hình và tiếng. Hãy cài FFmpeg rồi thử lại.");
        }
        if (o.contains("video unavailable") || o.contains("has been removed") || o.contains("http error 404")
                || o.contains("does not exist") || o.contains("not available") || o.contains("unable to find video")
                || o.contains("copyright claim") || o.contains("has been terminated")) {
            return new TranslatedError(
                    ErrorCode.VIDEO_UNAVAILABLE,
                    "Video không tồn tại, đã bị xoá hoặc không còn khả dụng.");
        }
        if (o.contains("timed out") || o.contains("timeout")) {
            return new TranslatedError(
                    ErrorCode.TIMEOUT,
                    "Kết nối tới nền tảng quá chậm. Hãy thử lại.");
        }
        if (o.contains("unable to download") || o.contains("http error 403")) {
            return new TranslatedError(
                    ErrorCode.PROCESSING_FAILED,
                    "Nền tảng từ chối yêu cầu tải. Hãy thử lại sau ít phút.");
        }
        return new TranslatedError(ErrorCode.PROCESSING_FAILED, GENERIC);
    }

    /** The last line starting with "ERROR:" (for the log), or the last non-empty line. */
    public static String lastErrorLine(String output) {
        if (output == null) {
            return "";
        }
        String[] lines = output.split("\\R");
        String last = "";
        for (int i = lines.length - 1; i >= 0; i--) {
            String line = lines[i].trim();
            if (line.startsWith("ERROR:")) {
                return line;
            }
            if (last.isEmpty() && !line.isEmpty()) {
                last = line;
            }
        }
        return last;
    }
}
