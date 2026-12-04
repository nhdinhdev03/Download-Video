package video.example.com.service;

import java.util.Locale;

/**
 * Turns yt-dlp's English error output into a short Vietnamese message the user can act on.
 */
public final class ErrorTranslator {

    public static final String GENERIC = "Không xử lý được video này. Hãy thử lại hoặc dùng một link khác.";

    private ErrorTranslator() {
    }

    public static String translate(String output) {
        if (output == null || output.isBlank()) {
            return GENERIC;
        }
        String o = output.toLowerCase(Locale.ROOT);

        if (o.contains("unsupported url")) {
            return "Link này không phải link video được hỗ trợ. Hãy mở video, bấm Chia sẻ và sao chép lại link.";
        }
        if (o.contains("drm") || o.contains("widevine") || o.contains("members-only")
                || o.contains("join this channel") || o.contains("requires payment")
                || o.contains("purchase this video")) {
            return "Video có bảo vệ bản quyền (DRM), yêu cầu hội viên hoặc trả phí nên không được hỗ trợ.";
        }
        if (o.contains("confirm your age") || o.contains("age-restricted")) {
            return "Video giới hạn độ tuổi trên YouTube và yêu cầu xác minh tài khoản nên không tải được.";
        }
        if (o.contains("live event will begin") || o.contains("premieres in")
                || o.contains("live stream recording is not available")
                || o.contains("this live event has ended")) {
            return "Video đang phát trực tiếp hoặc chưa công chiếu nên chưa thể tải.";
        }
        if (o.contains("sign in to confirm") || o.contains("not a bot")) {
            return "Nền tảng đang yêu cầu xác minh. Quản trị viên cần cấu hình cookies cho máy chủ, rồi thử lại.";
        }
        if (o.contains("private video") || o.contains("video is private") || o.contains("this account is private")
                || o.contains("content isn't available") && o.contains("private")) {
            return "Video đang ở chế độ riêng tư nên không tải được.";
        }
        if (o.contains("http error 429") || o.contains("too many requests")) {
            return "Nền tảng đang giới hạn lượt truy cập. Hãy thử lại sau vài phút.";
        }
        if (o.contains("login required") || o.contains("rate-limit reached") || o.contains("requires authentication")
                || o.contains("use --cookies") || o.contains("logged-in") || o.contains("log in")
                || o.contains("registered users")) {
            return "Nền tảng yêu cầu đăng nhập để xem video này. Quản trị viên cần cấu hình cookies cho máy chủ.";
        }
        if (o.contains("not available in your country") || o.contains("geo restrict") || o.contains("geo-restrict")
                || o.contains("uploader has not made this video available in your country")) {
            return "Video bị giới hạn theo khu vực, máy chủ không xem được.";
        }
        if (o.contains("no video formats found") || o.contains("there is no video") || o.contains("no video could be found")) {
            return "Bài viết này không có video để tải.";
        }
        if (o.contains("larger than max-filesize") || o.contains("max-filesize")) {
            return "Video vượt quá dung lượng tối đa máy chủ cho phép.";
        }
        if (o.contains("ffmpeg") && (o.contains("not found") || o.contains("not installed"))) {
            return "Máy chủ thiếu FFmpeg nên không ghép được hình và tiếng. Hãy cài FFmpeg rồi thử lại.";
        }
        if (o.contains("video unavailable") || o.contains("has been removed") || o.contains("http error 404")
                || o.contains("does not exist") || o.contains("not available") || o.contains("unable to find video")
                || o.contains("copyright claim") || o.contains("has been terminated")) {
            return "Video không tồn tại, đã bị xoá hoặc không còn khả dụng.";
        }
        if (o.contains("timed out") || o.contains("timeout")) {
            return "Kết nối tới nền tảng quá chậm. Hãy thử lại.";
        }
        if (o.contains("unable to download") || o.contains("http error 403")) {
            return "Nền tảng từ chối yêu cầu tải. Hãy thử lại sau ít phút.";
        }
        return GENERIC;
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
