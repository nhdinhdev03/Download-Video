import { FaYoutube } from "react-icons/fa";
import ComingSoonDownloader from "../ComingSoonDownloader/ComingSoonDownloader";

export default function YoutubeDownloader() {
  return (
    <ComingSoonDownloader
      platformId="youtube"
      name="YouTube"
      icon={FaYoutube}
      description="Trình tải YouTube Video và Shorts với tùy chọn chất lượng HD/Full HD đang được phát triển. Trong lúc chờ đợi, bạn có thể dùng ngay TikTok, Facebook và Instagram."
    />
  );
}
