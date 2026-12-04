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
        String webpageUrl,
        String vcodec,
        boolean hdr,
        List<QualityDetail> qualityDetails) {

    public record QualityDetail(
            int height,
            Integer fps,
            String vcodec,
            boolean hdr,
            Long filesize) {
    }

    public VideoInfo(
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
        this(platform, id, title, uploader, thumbnail, duration, width, height, fps, filesize,
                qualities, audioAvailable, webpageUrl, null, false, List.of());
    }
}
