package video.example.com.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import video.example.com.model.ErrorCode;
import video.example.com.model.Platform;

/**
 * Verified deterministic troubleshooting guides and product help based strictly on real
 * application behavior. Never speculates about private/deleted/blocked videos unless confirmed
 * by a verified backend error code.
 */
public final class AiSupportKnowledge {

    public static final String ACTION_RETRY = "retry_download";
    public static final String ACTION_OPEN_GUIDE = "open_guide";
    public static final String ACTION_CLEAR_URL = "clear_url";
    public static final String ACTION_LOWER_QUALITY = "choose_lower_quality";

    public record ProposedAction(String type, String label, Map<String, Object> params, boolean requiresConfirm) {
    }

    public record SupportGuide(
            String reply,
            List<String> steps,
            boolean canRetry,
            List<String> actions,
            List<String> suggestions,
            boolean deterministicError,
            List<ProposedAction> proposedActions) {
        public SupportGuide(
                String reply,
                List<String> steps,
                boolean canRetry,
                List<String> actions,
                List<String> suggestions,
                boolean deterministicError) {
            this(reply, steps, canRetry, actions, suggestions, deterministicError, List.of());
        }
    }

    private AiSupportKnowledge() {
    }

    public static String platformDisplay(String platformId) {
        if (platformId == null || platformId.isBlank()) {
            return null;
        }
        return Platform.fromId(platformId).map(Platform::displayName).orElse(null);
    }

    public static String stageLabelVi(String stage) {
        if (stage == null || stage.isBlank()) {
            return null;
        }
        return switch (stage.trim().toLowerCase(Locale.ROOT)) {
            case "validate" -> "Kiểm tra liên kết";
            case "preview" -> "Xem trước thông tin";
            case "queued" -> "Xếp hàng xử lý";
            case "fetching" -> "Kết nối tới nền tảng";
            case "downloading" -> "Tải luồng video";
            case "cleaning" -> "Xóa logo CapCut";
            case "processing" -> "Ghép hình ảnh & âm thanh";
            case "transcoding" -> "Tối ưu phát mượt";
            case "download" -> "Tải video";
            default -> null;
        };
    }

    public static boolean isRetryableCode(String errorCode) {
        if (errorCode == null) {
            return false;
        }
        return switch (errorCode) {
            case ErrorCode.TIMEOUT,
                    ErrorCode.NETWORK_ERROR,
                    ErrorCode.SERVER_BUSY,
                    ErrorCode.RATE_LIMITED,
                    ErrorCode.PROCESSING_FAILED,
                    ErrorCode.QUALITY_UNAVAILABLE,
                    ErrorCode.FILESIZE_EXCEEDED -> true;
            default -> false;
        };
    }

    public static List<String> defaultActionsFor(String errorCode) {
        List<String> actions = new ArrayList<>();
        if (isRetryableCode(errorCode)) {
            actions.add(ACTION_RETRY);
        }
        if (ErrorCode.INVALID_URL.equals(errorCode) || ErrorCode.UNSUPPORTED_PLATFORM.equals(errorCode)) {
            actions.add(ACTION_CLEAR_URL);
        }
        if (ErrorCode.TIMEOUT.equals(errorCode)
                || ErrorCode.FILESIZE_EXCEEDED.equals(errorCode)
                || ErrorCode.QUALITY_UNAVAILABLE.equals(errorCode)) {
            actions.add(ACTION_LOWER_QUALITY);
        }
        actions.add(ACTION_OPEN_GUIDE);
        return List.copyOf(actions);
    }

    public static List<String> suggestionsFor(String errorCode, String platformId) {
        if (errorCode != null) {
            return switch (errorCode) {
                case ErrorCode.TIMEOUT, ErrorCode.FILESIZE_EXCEEDED, ErrorCode.QUALITY_UNAVAILABLE -> List.of(
                        "Tôi có thể thử lại ngay không?",
                        "Vì sao không có chất lượng tôi muốn?",
                        "Nên chọn chất lượng nào để tải nhanh hơn?");
                case ErrorCode.INVALID_URL, ErrorCode.UNSUPPORTED_PLATFORM -> List.of(
                        "Làm sao sao chép đúng link video?",
                        "Web hiện hỗ trợ những nền tảng nào?",
                        "Tôi có thể thử lại ngay không?");
                default -> List.of(
                        "Tôi có thể thử lại ngay không?",
                        "Vì sao không có chất lượng tôi muốn?",
                        "Cách tải video về điện thoại như thế nào?");
            };
        }
        if ("youtube".equals(platformId)) {
            return List.of(
                    "Vì sao không có chất lượng tôi muốn?",
                    "Nên chọn Phát mượt mọi máy hay Chất lượng gốc?",
                    "Cách tải video về điện thoại như thế nào?");
        }
        return List.of(
                "Cách tải video về điện thoại như thế nào?",
                "Vì sao không có chất lượng tôi muốn?",
                "Web hỗ trợ những nền tảng nào?");
    }

    public static SupportGuide guideForError(String errorCode, String platformId, String stage) {
        if (errorCode == null) {
            return null;
        }
        String platName = platformDisplay(platformId);
        String platPrefix = platName != null ? "trên " + platName + " " : "";
        String stageVi = stageLabelVi(stage);
        String stageNote = stageVi != null ? " (tại bước " + stageVi + ")" : "";
        List<String> suggestions = suggestionsFor(errorCode, platformId);

        return switch (errorCode) {
            case ErrorCode.INVALID_URL -> new SupportGuide(
                    "Liên kết bạn dán chưa đúng định dạng video công khai" + stageNote + ".",
                    List.of(
                            "Mở video gốc, bấm Chia sẻ rồi chọn Sao chép liên kết.",
                            "Dán lại link vào ô nhập (hệ thống tự lọc bỏ chữ mô tả thừa).",
                            "Với YouTube, đảm bảo link trỏ tới một video cụ thể (/watch?v=..., /shorts/... hoặc youtu.be/...)."),
                    false,
                    List.of(ACTION_CLEAR_URL, ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.UNSUPPORTED_PLATFORM -> new SupportGuide(
                    "Trang web trong liên kết hiện chưa nằm trong danh sách hỗ trợ.",
                    List.of(
                            "Hiện ứng dụng chỉ hỗ trợ TikTok, Facebook, Instagram, CapCut và YouTube.",
                            "Nếu bạn dán link hợp lệ của một trong 5 nền tảng này, web sẽ tự chuyển sang đúng trang tải.",
                            "Xóa link cũ và dán lại liên kết thuộc 5 nền tảng hỗ trợ."),
                    false,
                    List.of(ACTION_CLEAR_URL, ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.VIDEO_PRIVATE -> new SupportGuide(
                    "Hệ thống xác nhận video " + platPrefix + "đang ở chế độ riêng tư nên không thể truy cập.",
                    List.of(
                            "Công cụ chỉ hỗ trợ các video đang đặt ở chế độ Công khai (Public).",
                            "Kiểm tra xem bài đăng có nằm trong nhóm kín, tài khoản riêng tư hoặc chỉ bạn bè hay không.",
                            "Hãy thử với một liên kết video công khai khác."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.VIDEO_UNAVAILABLE -> new SupportGuide(
                    "Máy chủ xác nhận video " + platPrefix + "không còn khả dụng" + stageNote + ".",
                    List.of(
                            "Mở thử link gốc trong trình duyệt để kiểm tra video còn xem được không.",
                            "Nếu link rút gọn đã hết hạn, hãy mở video và sao chép lại liên kết chia sẻ mới.",
                            "Nếu video đã bị xóa hoặc gỡ bản quyền trên nền tảng, hệ thống sẽ không tải được."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.DRM_OR_PAID -> new SupportGuide(
                    "Video " + platPrefix + "có bảo vệ bản quyền (DRM), yêu cầu hội viên hoặc trả phí.",
                    List.of(
                            "Ứng dụng không hỗ trợ và không vượt cơ chế bảo vệ DRM, phim thuê hay nội dung hội viên.",
                            "Hãy chọn một video công khai miễn phí mà bạn có quyền lưu trữ cá nhân."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.AGE_RESTRICTED -> new SupportGuide(
                    "Video " + platPrefix + "đang bị giới hạn độ tuổi và yêu cầu xác minh tài khoản.",
                    List.of(
                            "Máy chủ không đăng nhập tài khoản người dùng nên không tải được video giới hạn độ tuổi.",
                            "Hãy chọn video công khai không giới hạn độ tuổi."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.LIVE_UNSUPPORTED -> new SupportGuide(
                    "Video đang phát trực tiếp (Live) hoặc chưa tới giờ công chiếu.",
                    List.of(
                            "Hiện công cụ chỉ tải được video đã đăng hoàn chỉnh.",
                            "Hãy chờ buổi phát trực tiếp kết thúc và nền tảng xử lý xong bản ghi rồi thử lại."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.GEO_RESTRICTED -> new SupportGuide(
                    "Video " + platPrefix + "bị giới hạn khu vực địa lý so với vị trí máy chủ.",
                    List.of(
                            "Chủ sở hữu nội dung đã chặn phát video ở khu vực máy chủ đang đặt.",
                            "Thử lại ngay sẽ không bỏ qua được giới hạn khu vực này."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.AUTH_REQUIRED -> new SupportGuide(
                    "Nền tảng " + platPrefix + "đang yêu cầu xác minh đăng nhập từ phía máy chủ.",
                    List.of(
                            "Đây là yêu cầu xác minh từ nền tảng nguồn, không phải lỗi thao tác của bạn.",
                            "Bạn có thể thử lại sau vài phút hoặc thử với link video công khai khác.",
                            "Nếu lỗi lặp lại liên tục, quản trị viên cần cập nhật cấu hình cookies trên máy chủ."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.RATE_LIMITED -> new SupportGuide(
                    "Nền tảng nguồn đang tạm giới hạn tần suất truy cập" + stageNote + ".",
                    List.of(
                            "Chờ khoảng 2–5 phút để nền tảng gỡ giới hạn tạm thời.",
                            "Tránh bấm tải lặp liên tiếp nhiều lần trong thời gian ngắn.",
                            "Sau đó bấm Thử lại tải (liên kết của bạn vẫn được giữ nguyên)."),
                    true,
                    List.of(ACTION_RETRY, ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.NO_VIDEO_IN_POST -> new SupportGuide(
                    "Liên kết " + platPrefix + "không chứa luồng video để tải.",
                    List.of(
                            "Kiểm tra bài viết xem đó có phải bài chỉ gồm ảnh, văn bản hoặc đường dẫn trang chủ không.",
                            "Mở đúng bài đăng có video (hoặc mẫu CapCut công khai) rồi sao chép lại link."),
                    false,
                    List.of(ACTION_CLEAR_URL, ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.QUALITY_UNAVAILABLE -> new SupportGuide(
                    "Mức chất lượng bạn chọn không có sẵn ở video nguồn.",
                    List.of(
                            "Ứng dụng chỉ hiển thị và tải các độ phân giải video gốc thực sự có, không tự nâng khống chất lượng.",
                            "Chuyển sang mức Tự động · Tốt nhất hoặc một độ phân giải thấp hơn đang hiển thị.",
                            "Bấm Thử lại tải để tiếp tục."),
                    true,
                    List.of(ACTION_LOWER_QUALITY, ACTION_RETRY, ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.FILESIZE_EXCEEDED -> new SupportGuide(
                    "Dung lượng video ở chất lượng đang chọn vượt giới hạn máy chủ cho phép.",
                    List.of(
                            "Chọn mức độ phân giải thấp hơn (ví dụ 1080p hoặc 720p thay vì 4K/8K).",
                            "Nếu chỉ cần tiếng, chọn MP3 · Chỉ âm thanh để tệp nhẹ hơn nhiều.",
                            "Sau khi đổi mức chất lượng, bấm Thử lại tải."),
                    true,
                    List.of(ACTION_LOWER_QUALITY, ACTION_RETRY, ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.TIMEOUT -> new SupportGuide(
                    "Quá trình xử lý " + platPrefix + "vượt quá thời gian chờ" + stageNote + ".",
                    List.of(
                            "Chọn độ phân giải thấp hơn (1080p hoặc 720p) nếu video là 4K/8K hoặc có thời lượng dài.",
                            "Kiểm tra kết nối mạng đang ổn định rồi bấm Thử lại tải.",
                            "Liên kết và tùy chọn của bạn vẫn được giữ nguyên để thử lại bằng một chạm."),
                    true,
                    List.of(ACTION_RETRY, ACTION_LOWER_QUALITY, ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.SERVER_BUSY -> new SupportGuide(
                    "Máy chủ đang xử lý nhiều lượt tải cùng lúc nên tạm quá tải.",
                    List.of(
                            "Chờ khoảng 30–60 giây để các tác vụ hiện tại hoàn tất.",
                            "Bấm Thử lại tải mà không cần dán lại liên kết."),
                    true,
                    List.of(ACTION_RETRY, ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.FFMPEG_MISSING -> new SupportGuide(
                    "Máy chủ hiện thiếu công cụ FFmpeg nên chưa thể ghép hình + tiếng độ phân giải cao hoặc tách MP3.",
                    List.of(
                            "Thử chọn mức chất lượng thấp hơn có sẵn âm thanh hoặc thử lại sau khi máy chủ hoàn tất cài FFmpeg.",
                            "Nếu bạn là quản trị viên, hãy cài FFmpeg vào PATH hoặc cấu hình downloader.ffmpeg-location."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.YTDLP_MISSING -> new SupportGuide(
                    "Máy chủ hiện thiếu công cụ xử lý yt-dlp nên tạm thời chưa trích xuất được video.",
                    List.of(
                            "Tác vụ tải hiện chưa thể thực hiện cho tới khi máy chủ khắc phục.",
                            "Quản trị viên cần cài đặt yt-dlp và khởi động lại dịch vụ."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.NETWORK_ERROR -> new SupportGuide(
                    "Kết nối tới máy chủ bị gián đoạn" + stageNote + ".",
                    List.of(
                            "Kiểm tra Wi-Fi hoặc mạng di động 4G/5G trên thiết bị của bạn.",
                            "Đảm bảo máy chủ backend vẫn đang hoạt động.",
                            "Bấm Thử lại tải — liên kết và chất lượng bạn chọn vẫn được giữ nguyên."),
                    true,
                    List.of(ACTION_RETRY, ACTION_OPEN_GUIDE),
                    suggestions,
                    true);

            case ErrorCode.PROCESSING_FAILED -> new SupportGuide(
                    "Máy chủ gặp lỗi khi xử lý video " + platPrefix + stageNote
                            + " và chưa xác nhận nguyên nhân cụ thể (chưa xác nhận video riêng tư hay bị xóa).",
                    List.of(
                            "Bấm Thử lại tải một lần nữa vì nền tảng nguồn đôi khi từ chối tạm thời.",
                            "Thử bấm Xem trước lại hoặc chọn mức chất lượng thấp hơn (1080p/720p).",
                            "Kiểm tra link gốc vẫn mở xem công khai được trên trình duyệt."),
                    true,
                    List.of(ACTION_RETRY, ACTION_LOWER_QUALITY, ACTION_OPEN_GUIDE),
                    suggestions,
                    false);

            default -> null;
        };
    }

    /**
     * Handles direct questions about retry timing, quality options, how to download, playback mode,
     * CapCut watermark removal, or MP3 extraction using verified product rules.
     */
    public static SupportGuide matchTopicGuide(String question, String errorCode, String platformId, String stage) {
        if (question == null || question.isBlank()) {
            return null;
        }
        String q = question.toLowerCase(Locale.ROOT);

        // 0. Interactive Platform Commands (Developer X-Ray, Adaptive Perf, Guided Tour, Theme/Lang/Font)
        if (q.contains("xây dựng như thế nào") || q.contains("kiến trúc") || q.contains("x-ray") || q.contains("xray")
                || q.contains("developer mode") || q.contains("công nghệ gì") || q.contains("tech stack")) {
            return new SupportGuide(
                    "Nhdinh Platform được xây dựng bằng React 18 + Vite 5 + UI/UX Pro Max Design System ở Frontend và Java 17 + Spring Boot 3.5 + SSE/yt-dlp/FFmpeg ở Backend.",
                    List.of(
                            "Mở bảng Hiệu năng trên thanh đầu trang (hoặc nhấn Alt + Shift + X) để theo dõi tốc độ thực tế và tối ưu chế độ hiển thị.",
                            "Chọn chế độ AUTO / HIGH / BALANCED / LITE tùy cấu hình thiết bị và theo dõi Core Web Vitals trực tiếp."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    List.of("Xem thông số hiệu năng trang", "Bắt đầu tham quan hướng dẫn", "Máy tôi hơi yếu, website bị giật"),
                    true,
                    List.of(
                            new ProposedAction("OPEN_DEVELOPER_XRAY", "Mở bảng Hiệu năng", Map.of("tab", "performance"), false)));
        }

        if (q.contains("máy yếu") || q.contains("hơi yếu") || q.contains("bị giật") || q.contains("lag")
                || q.contains("tiết kiệm hiệu ứng") || q.contains("giảm hiệu ứng") || q.contains("chế độ nhẹ")
                || q.contains("lite mode")) {
            return new SupportGuide(
                    "Bạn nên bật chế độ Tiết kiệm hiệu ứng (LITE) để tắt hiệu ứng 3D, giảm blur/shadow nặng và ưu tiên tốc độ phản hồi tối đa.",
                    List.of(
                            "Bấm nút xác nhận bên dưới để chuyển ngay sang chế độ LITE (tự lưu trên trình duyệt này).",
                            "Các hiệu ứng nghiêng 3D và đổ bóng nặng sẽ được tắt tự động nhưng giữ nguyên toàn bộ chức năng.",
                            "Bạn có thể đổi lại AUTO / HIGH / BALANCED / LITE bất cứ lúc nào trong Developer X-Ray → Hiệu năng."),
                    false,
                    List.of(),
                    List.of("Xem thông số hiệu năng trang", "Cách tải video về điện thoại như thế nào?", "Website này được xây dựng như thế nào?"),
                    true,
                    List.of(
                            new ProposedAction("REDUCE_ANIMATIONS", "Bật chế độ tiết kiệm hiệu ứng (LITE)", Map.of("mode", "lite"), true),
                            new ProposedAction("SHOW_PERFORMANCE", "Mở bảng Hiệu năng", Map.of("tab", "performance"), false)));
        }

        if (q.contains("hiệu năng") || q.contains("performance") || q.contains("web vitals") || q.contains("tốc độ tải trang")) {
            return new SupportGuide(
                    "Bạn có thể theo dõi thời gian phản hồi API thực tế, số request phiên hiện tại và Core Web Vitals (LCP, CLS, TTFB, INP) trực tiếp trong Developer X-Ray.",
                    List.of(
                            "Bấm Mở bảng Hiệu năng bên dưới để mở ngay tab Hiệu năng.",
                            "Chuyển đổi giữa AUTO, HIGH, BALANCED và LITE để kiểm tra tác động tức thì."),
                    false,
                    List.of(),
                    List.of("Máy tôi hơi yếu, website bị giật", "Website này được xây dựng như thế nào?"),
                    true,
                    List.of(new ProposedAction("SHOW_PERFORMANCE", "Mở bảng Hiệu năng (X-Ray)", Map.of("tab", "performance"), false)));
        }

        if (q.contains("tham quan") || q.contains("guided tour") || q.contains("tour") || q.contains("giới thiệu web")) {
            return new SupportGuide(
                    "Tôi có thể dẫn bạn đi qua nhanh các khu vực nổi bật của Nhdinh Platform bằng chế độ hướng dẫn tương tác từng bước.",
                    List.of(
                            "Bấm Bắt đầu tham quan tương tác bên dưới.",
                            "Dùng phím mũi tên Trái/Phải hoặc nút Tiếp theo/Quay lại để xem từng tính năng, bấm Escape để thoát."),
                    false,
                    List.of(),
                    List.of("Website này được xây dựng như thế nào?", "Máy tôi hơi yếu, website bị giật"),
                    true,
                    List.of(new ProposedAction("START_GUIDED_TOUR", "Bắt đầu tham quan tương tác", Map.of(), false)));
        }

        if (q.contains("chế độ tối") || q.contains("dark mode") || q.contains("chế độ sáng") || q.contains("light mode")
                || q.contains("đổi giao diện") || q.contains("theme")) {
            String targetTheme = (q.contains("tối") || q.contains("dark")) ? "dark"
                    : (q.contains("sáng") || q.contains("light")) ? "light" : "system";
            String label = "dark".equals(targetTheme) ? "Chuyển sang Chế độ tối"
                    : "light".equals(targetTheme) ? "Chuyển sang Chế độ sáng" : "Dùng theo giao diện hệ thống";
            return new SupportGuide(
                    "Bạn có thể đổi giữa Chế độ sáng, Chế độ tối hoặc Theo hệ thống ngay lập tức.",
                    List.of("Bấm xác nhận bên dưới để áp dụng ngay giao diện bạn chọn."),
                    false,
                    List.of(),
                    List.of("Tăng cỡ chữ cho dễ đọc", "Máy tôi hơi yếu, website bị giật"),
                    true,
                    List.of(new ProposedAction("CHANGE_THEME", label, Map.of("theme", targetTheme), true)));
        }

        if (q.contains("cỡ chữ") || q.contains("chữ nhỏ") || q.contains("chữ lớn") || q.contains("font size")) {
            return new SupportGuide(
                    "Bạn có thể bật chế độ cỡ chữ lớn hơn (+12%) để đọc thoải mái trên màn hình nhỏ hoặc độ phân giải cao.",
                    List.of("Bấm xác nhận bên dưới để bật cỡ chữ lớn (tự lưu trên trình duyệt)."),
                    false,
                    List.of(),
                    List.of("Chuyển sang chế độ tối", "Máy tôi hơi yếu, website bị giật"),
                    true,
                    List.of(new ProposedAction("INCREASE_FONT_SIZE", "Bật cỡ chữ lớn (+12%)", Map.of("scale", "large"), true)));
        }

        if (q.contains("đổi ngôn ngữ") || q.contains("tiếng anh") || q.contains("english") || q.contains("language")) {
            String targetLang = (q.contains("anh") || q.contains("english")) ? "en" : "vi";
            String label = "en".equals(targetLang) ? "Chuyển sang Tiếng Anh (EN)" : "Chuyển sang Tiếng Việt (VI)";
            return new SupportGuide(
                    "Ứng dụng hỗ trợ đa ngôn ngữ (Tiếng Việt mặc định, English, Nhật, Hàn, Trung, Thái, Indo, Tây Ban Nha).",
                    List.of("Bấm xác nhận bên dưới để chuyển ngôn ngữ ngay."),
                    false,
                    List.of(),
                    List.of("Bắt đầu tham quan hướng dẫn"),
                    true,
                    List.of(new ProposedAction("CHANGE_LANGUAGE", label, Map.of("lang", targetLang), true)));
        }

        if (q.contains("liên hệ") || q.contains("góp ý") || q.contains("báo lỗi cho admin") || q.contains("feedback")) {
            return new SupportGuide(
                    "Bạn có thể liên hệ trực tiếp với quản trị viên qua Email hỗ trợ hoặc mở báo lỗi trên GitHub.",
                    List.of(
                            "Bấm Mở hộp Liên hệ bên dưới (hoặc nút Liên hệ màu xanh ở góc dưới phải màn hình).",
                            "Sao chép email hỗ trợ hoặc gửi mô tả lỗi chi tiết kèm nền tảng và mã lỗi."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    List.of("Bắt đầu tham quan hướng dẫn"),
                    true,
                    List.of(new ProposedAction("OPEN_FEEDBACK", "Mở hộp Liên hệ & Báo lỗi", Map.of(), false)));
        }

        // 1. "Tôi có thể thử lại ngay không?"
        if (q.contains("thử lại") || q.contains("tai lai") || q.contains("tải lại") || q.contains("retry")) {
            if (errorCode != null) {
                if (ErrorCode.RATE_LIMITED.equals(errorCode)) {
                    return new SupportGuide(
                            "Bạn nên chờ 2–5 phút rồi mới thử lại vì nền tảng đang giới hạn tần suất.",
                            List.of(
                                    "Chờ vài phút và không bấm tải lặp liên tục.",
                                    "Sau đó bấm Thử lại tải bằng liên kết đã giữ sẵn."),
                            true,
                            List.of(ACTION_RETRY, ACTION_OPEN_GUIDE),
                            suggestionsFor(errorCode, platformId),
                            true);
                }
                if (isRetryableCode(errorCode)) {
                    return new SupportGuide(
                            "Có, lỗi này có thể thử lại ngay mà không cần dán lại liên kết.",
                            List.of(
                                    "Nếu trước đó bị chậm hoặc quá thời gian chờ, hãy hạ xuống 1080p hoặc 720p trước.",
                                    "Bấm nút Thử lại tải bên dưới để chạy lại đúng tác vụ hiện tại."),
                            true,
                            defaultActionsFor(errorCode),
                            suggestionsFor(errorCode, platformId),
                            true);
                }
                return new SupportGuide(
                        "Thử lại ngay với cùng liên kết này nhiều khả năng vẫn sẽ gặp lại lỗi.",
                        List.of(
                                "Kiểm tra lại liên kết gốc xem video có đang công khai và nằm trong 5 nền tảng hỗ trợ không.",
                                "Sao chép một liên kết video công khai hợp lệ khác rồi dán vào ô nhập."),
                        false,
                        defaultActionsFor(errorCode),
                        suggestionsFor(errorCode, platformId),
                        true);
            }
            return new SupportGuide(
                    "Khi tải lỗi do mạng, quá thời gian chờ hoặc máy chủ bận, bạn có thể bấm Thử lại tải ngay.",
                    List.of(
                            "Hệ thống luôn giữ sẵn liên kết và mức chất lượng bạn đã chọn khi lỗi xảy ra.",
                            "Với lỗi link sai hoặc video riêng tư/DRM, hãy đổi sang link video công khai hợp lệ trước."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestionsFor(null, platformId),
                    false);
        }

        // 2. "Vì sao tải thất bại?" when errorCode is known
        if (errorCode != null && (q.contains("vì sao") || q.contains("tại sao") || q.contains("nguyên nhân")
                || q.contains("bị lỗi") || q.contains("thất bại") || q.contains("lỗi gì")
                || q.contains("why") || q.contains("error"))) {
            if (!q.contains("chất lượng") && !q.contains("quality") && !q.contains("4k") && !q.contains("1080")) {
                return guideForError(errorCode, platformId, stage);
            }
        }

        // 3. Quality options ("Vì sao không có chất lượng tôi muốn?" / "chọn chất lượng nào")
        if (q.contains("chất lượng") || q.contains("độ phân giải") || q.contains("1080") || q.contains("4k")
                || q.contains("8k") || q.contains("720") || q.contains("quality") || q.contains("resolution")) {
            boolean wantFaster = q.contains("nhanh") || q.contains("nhẹ") || q.contains("dung lượng");
            if (wantFaster) {
                return new SupportGuide(
                        "Để tải nhanh và nhẹ bộ nhớ hơn, hãy chọn 720p HD hoặc 1080p Full HD.",
                        List.of(
                                "720p HD phù hợp cho điện thoại và mạng di động 4G/5G.",
                                "1080p Full HD cân bằng tốt giữa độ sắc nét và thời gian xử lý.",
                                "Nếu chỉ cần âm thanh nền, chọn MP3 · Chỉ âm thanh."),
                        isRetryableCode(errorCode),
                        defaultActionsFor(errorCode),
                        suggestionsFor(errorCode, platformId),
                        true);
            }
            return new SupportGuide(
                    "Hệ thống chỉ hiển thị các mức chất lượng mà video nguồn thực sự có, không tự nâng khống độ phân giải.",
                    List.of(
                            "Bấm Xem trước sau khi dán link để kiểm tra toàn bộ độ phân giải gốc của video.",
                            "Với YouTube Shorts hoặc video dọc, mức chất lượng tính theo cạnh ngắn (ví dụ 720×1280 là 720p).",
                            "Nếu video YouTube thiếu 1080p/4K, kiểm tra xem máy chủ có cảnh báo thiếu FFmpeg hay không."),
                    isRetryableCode(errorCode),
                    defaultActionsFor(errorCode),
                    suggestionsFor(errorCode, platformId),
                    true);
        }

        // 4. Playback mode / black screen / only audio ("Phát mượt mọi máy" vs "Chất lượng gốc")
        if (q.contains("phát mượt") || q.contains("không hiện hình") || q.contains("chỉ có tiếng")
                || q.contains("màn hình đen") || q.contains("vlc") || q.contains("av1") || q.contains("codec")) {
            return new SupportGuide(
                    "Nên giữ chế độ Phát mượt mọi máy nếu bạn mở video bằng trình phát mặc định trên điện thoại hoặc Windows.",
                    List.of(
                            "Chế độ Phát mượt mọi máy tự tối ưu để phát trực tiếp trên iPhone, Android và Windows Media Player.",
                            "Chế độ Chất lượng gốc giữ nguyên luồng 4K/8K nguồn (có thể là AV1/VP9) — nên mở bằng VLC hoặc trình duyệt Chrome.",
                            "Nếu tệp đã tải chỉ có tiếng, hãy mở tệp bằng VLC hoặc tải lại ở chế độ Phát mượt mọi máy."),
                    isRetryableCode(errorCode),
                    defaultActionsFor(errorCode),
                    suggestionsFor(errorCode, platformId),
                    true);
        }

        // 5. Supported platforms
        if (q.contains("nền tảng nào") || q.contains("hỗ trợ những") || q.contains("hỗ trợ web")) {
            return new SupportGuide(
                    "Nhdinh Downloader hiện hỗ trợ 5 nền tảng video công khai: TikTok, Facebook, Instagram, CapCut và YouTube.",
                    List.of(
                            "Hỗ trợ link đầy đủ lẫn link rút gọn (vt.tiktok.com, fb.watch, instagr.am, youtu.be, capcut.com/tv2/).",
                            "Bạn có thể dán link ở bất kỳ trang tải nào — web tự động chuyển sang đúng nền tảng.",
                            "Chỉ hỗ trợ video công khai, không hỗ trợ video riêng tư, nhóm kín hoặc bảo vệ DRM."),
                    false,
                    List.of(ACTION_OPEN_GUIDE),
                    suggestionsFor(null, platformId),
                    true);
        }

        // 6. CapCut watermark / MP3
        if (q.contains("logo") || q.contains("watermark") || q.contains("capcut")) {
            return new SupportGuide(
                    "Trang tải CapCut tự động nhận diện và xóa logo góc khi bạn dán link mẫu CapCut công khai.",
                    List.of(
                            "Mở mẫu trên CapCut, bấm Chia sẻ → Sao chép liên kết (/tv2/... hoặc /template-detail/...).",
                            "Dán link vào trình tải CapCut và bấm Tải video.",
                            "Chờ bước Xóa logo hoàn tất rồi lưu tệp MP4 về máy."),
                    isRetryableCode(errorCode),
                    defaultActionsFor(errorCode),
                    suggestionsFor(errorCode, "capcut"),
                    true);
        }

        if (q.contains("mp3") || q.contains("âm thanh") || q.contains("tách nhạc")) {
            return new SupportGuide(
                    "Bạn có thể tách riêng âm thanh MP3 từ mọi video công khai có âm thanh.",
                    List.of(
                            "Dán liên kết video rồi chờ hiển thị tùy chọn chất lượng.",
                            "Chọn mục MP3 · Chỉ âm thanh rồi bấm Tải video.",
                            "Nếu video nguồn không có âm thanh, tùy chọn MP3 sẽ tự ẩn."),
                    isRetryableCode(errorCode),
                    defaultActionsFor(errorCode),
                    suggestionsFor(errorCode, platformId),
                    true);
        }

        // 7. How to download (desktop / mobile / iPhone / Android)
        if (q.contains("cách tải") || q.contains("làm sao") || q.contains("hướng dẫn")
                || q.contains("điện thoại") || q.contains("iphone") || q.contains("android")
                || q.contains("lưu ở đâu") || q.contains("sao chép")) {
            return new SupportGuide(
                    "Bạn có thể tải video công khai về máy tính hoặc điện thoại trong 3 bước gọn nhẹ.",
                    List.of(
                            "Mở video công khai → bấm Chia sẻ → Sao chép liên kết.",
                            "Dán link vào ô nhập, chọn độ phân giải phù hợp rồi bấm Tải video.",
                            "Khi hiện Tệp đã sẵn sàng, bấm Lưu tệp về máy (lưu vào Tệp/Files trên iPhone hoặc Tải xuống/Downloads trên Android và máy tính)."),
                    isRetryableCode(errorCode),
                    defaultActionsFor(errorCode),
                    suggestionsFor(errorCode, platformId),
                    true);
        }

        return null;
    }

    /** Returns true when a question without error context is clearly outside video-downloader support. */
    public static boolean isClearlyOutOfScope(String question, String errorCode) {
        if (errorCode != null) {
            return false;
        }
        if (question == null || question.isBlank()) {
            return false;
        }
        String q = question.toLowerCase(Locale.ROOT);
        String[] inScopeKeywords = {
                "tải", "download", "video", "link", "url", "liên kết", "lỗi", "error", "thất bại",
                "thử lại", "chất lượng", "quality", "1080", "720", "480", "4k", "8k", "mp4", "mp3",
                "âm thanh", "tiktok", "facebook", "fb", "instagram", "capcut", "youtube", "youtu",
                "logo", "watermark", "xem trước", "preview", "điện thoại", "iphone", "android",
                "safari", "chrome", "mạng", "chậm", "timeout", "phát", "codec", "vlc", "ffmpeg",
                "gần đây", "lịch sử", "bản quyền", "hỗ trợ", "cách dùng", "hướng dẫn", "nhdinh",
                "x-ray", "xray", "kiến trúc", "xây dựng", "công nghệ", "hiệu năng", "performance",
                "máy yếu", "giật", "lag", "lite", "hiệu ứng", "tour", "tham quan", "theme",
                "tối", "sáng", "dark", "light", "ngôn ngữ", "english", "cỡ chữ", "font", "liên hệ", "góp ý"
        };
        for (String kw : inScopeKeywords) {
            if (q.contains(kw)) {
                return false;
            }
        }
        // Very short greetings or ambiguous questions ask for more info rather than hard refusal
        if (q.length() < 18) {
            return false;
        }
        return true;
    }
}
