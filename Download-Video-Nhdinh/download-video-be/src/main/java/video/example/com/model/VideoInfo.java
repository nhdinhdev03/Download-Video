package video.example.com.model;

import java.util.List;

/**
 * What the preview step tells the client about a video.
 */
public record VideoInfo(
        String platform,
        String id,
        String title,
        String uploader,
        String thumbnail,
        Double duration,
        Integer width,
        Integer height,
        Integer fps,
        Long filesize,
        List<Integer> qualities,
        boolean audioAvailable,
        String webpageUrl) {
}
